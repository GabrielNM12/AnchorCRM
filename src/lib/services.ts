import "server-only";
import type {
  Campaign,
  CampaignMessage,
  CampaignStats,
  Contact,
  Database,
  MessageStatus,
  Profile,
} from "./types";
import { MESSAGE_STATUS } from "./types";
import { HttpError, str } from "./http";
import { newId, now } from "./db";
import { normalizePhone } from "./phone";

/* ---------------- Perfis ---------------- */

export function sanitizeProfile(input: Record<string, unknown>, base?: Profile): Profile {
  const t = now();
  const p: Profile = {
    id: base?.id ?? newId(),
    name: "name" in input ? str(input.name, 120) : base?.name ?? "",
    role: "role" in input ? str(input.role, 300) : base?.role ?? "",
    company: "company" in input ? str(input.company, 200) : base?.company ?? "",
    phone: "phone" in input ? str(input.phone, 40) : base?.phone ?? "",
    context: "context" in input ? str(input.context, 4000) : base?.context ?? "",
    style: "style" in input ? str(input.style, 2000) : base?.style ?? "",
    sampleMessage: "sampleMessage" in input ? str(input.sampleMessage, 2000) : base?.sampleMessage ?? "",
    signature: "signature" in input ? str(input.signature, 200) : base?.signature ?? "",
    createdAt: base?.createdAt ?? t,
    updatedAt: t,
  };
  if (!p.name) throw new HttpError("O perfil precisa de um nome.");
  return p;
}

/* ---------------- Contatos ---------------- */

function sanitizeExtra(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const key = str(k, 80);
    if (key) out[key] = typeof val === "string" ? val.trim().slice(0, 2000) : String(val ?? "");
  }
  return out;
}

export function sanitizeContact(input: Record<string, unknown>, base?: Contact): Contact {
  const t = now();
  const c: Contact = {
    id: base?.id ?? newId(),
    name: "name" in input ? str(input.name, 160) : base?.name ?? "",
    phone: "phone" in input ? str(input.phone, 40) : base?.phone ?? "",
    email: "email" in input ? str(input.email, 200) : base?.email ?? "",
    company: "company" in input ? str(input.company, 200) : base?.company ?? "",
    jobTitle: "jobTitle" in input ? str(input.jobTitle, 160) : base?.jobTitle ?? "",
    notes: "notes" in input ? str(input.notes, 4000) : base?.notes ?? "",
    extra: "extra" in input ? sanitizeExtra(input.extra) : base?.extra ?? {},
    createdAt: base?.createdAt ?? t,
    updatedAt: t,
  };
  if (!c.name && !c.phone && !c.email) throw new HttpError("O contato precisa de nome, telefone ou e-mail.");
  return c;
}

/** Chave para achar duplicados: telefone normalizado ou e-mail. */
export function contactKey(c: Pick<Contact, "phone" | "email">): string | null {
  const p = normalizePhone(c.phone);
  if (p) return "p:" + p;
  const e = c.email.trim().toLowerCase();
  return e ? "e:" + e : null;
}

/** Junta dados novos num contato existente sem apagar o que já havia. */
export function mergeContact(existing: Contact, incoming: Contact): Contact {
  const pick = (a: string, b: string) => (b ? b : a);
  return {
    ...existing,
    name: pick(existing.name, incoming.name),
    phone: pick(existing.phone, incoming.phone),
    email: pick(existing.email, incoming.email),
    company: pick(existing.company, incoming.company),
    jobTitle: pick(existing.jobTitle, incoming.jobTitle),
    notes: pick(existing.notes, incoming.notes),
    extra: { ...existing.extra, ...Object.fromEntries(Object.entries(incoming.extra).filter(([, v]) => v)) },
    updatedAt: now(),
  };
}

/* ---------------- Campanhas ---------------- */

export function sanitizeCampaign(input: Record<string, unknown>, db: Database, base?: Campaign): Campaign {
  const t = now();
  let defaultProfileId = base?.defaultProfileId ?? null;
  if ("defaultProfileId" in input) {
    const id = str(input.defaultProfileId, 80);
    if (id && !db.profiles.some((p) => p.id === id)) throw new HttpError("Perfil não encontrado.");
    defaultProfileId = id || null;
  }
  let maxChars = base?.maxChars ?? 450;
  if ("maxChars" in input) {
    const n = Number(input.maxChars);
    if (Number.isFinite(n)) maxChars = Math.min(1500, Math.max(120, Math.round(n)));
  }
  const c: Campaign = {
    id: base?.id ?? newId(),
    name: "name" in input ? str(input.name, 160) : base?.name ?? "",
    goal: "goal" in input ? str(input.goal, 3000) : base?.goal ?? "",
    tone: "tone" in input ? str(input.tone, 120) || "Próximo e caloroso" : base?.tone ?? "Próximo e caloroso",
    maxChars,
    instructions: "instructions" in input ? str(input.instructions, 3000) : base?.instructions ?? "",
    defaultProfileId,
    createdAt: base?.createdAt ?? t,
    updatedAt: t,
  };
  if (!c.name) throw new HttpError("A campanha precisa de um nome.");
  return c;
}

export function campaignStats(db: Database, campaignId: string): CampaignStats {
  const msgs = db.messages.filter((m) => m.campaignId === campaignId);
  return {
    total: msgs.length,
    withMessage: msgs.filter((m) => m.body.trim()).length,
    sent: msgs.filter((m) => m.status !== "pendente").length,
    replied: msgs.filter((m) => m.status === "respondeu" || m.status === "reuniao").length,
  };
}

/** Adiciona contatos a uma campanha, ignorando os que já estão nela. */
export function addContactsToCampaign(db: Database, campaignId: string, contactIds: string[]): number {
  const campaign = db.campaigns.find((c) => c.id === campaignId);
  if (!campaign) throw new HttpError("Campanha não encontrada.", 404);
  const already = new Set(db.messages.filter((m) => m.campaignId === campaignId).map((m) => m.contactId));
  const valid = new Set(db.contacts.map((c) => c.id));
  let added = 0;
  for (const contactId of contactIds) {
    if (!valid.has(contactId) || already.has(contactId)) continue;
    const t = now();
    db.messages.push({
      id: newId(),
      campaignId,
      contactId,
      profileId: null,
      body: "",
      status: "pendente",
      aiGenerated: false,
      generatedWithProfileId: null,
      sentAt: null,
      createdAt: t,
      updatedAt: t,
    });
    already.add(contactId);
    added++;
  }
  return added;
}

export function updateMessage(db: Database, msg: CampaignMessage, input: Record<string, unknown>) {
  if ("body" in input) {
    const body = str(input.body, 4000);
    if (body !== msg.body) {
      msg.body = body;
      msg.aiGenerated = false;
    }
  }
  if ("profileId" in input) {
    const id = str(input.profileId, 80);
    if (id && !db.profiles.some((p) => p.id === id)) throw new HttpError("Perfil não encontrado.");
    msg.profileId = id || null;
  }
  if ("status" in input) {
    const s = str(input.status, 40) as MessageStatus;
    if (!MESSAGE_STATUS.some((x) => x.value === s)) throw new HttpError("Status inválido.");
    if (s !== "pendente" && !msg.sentAt) msg.sentAt = now();
    if (s === "pendente") msg.sentAt = null;
    msg.status = s;
  }
  msg.updatedAt = now();
}

export function effectiveProfileId(msg: CampaignMessage, campaign: Campaign): string | null {
  return msg.profileId ?? campaign.defaultProfileId ?? null;
}
