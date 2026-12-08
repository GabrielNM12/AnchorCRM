import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type {
  Campaign,
  CampaignMessage,
  CampaignStats,
  CampaignSummary,
  Contact,
  MessageStatus,
  Profile,
} from "./types";
import { MESSAGE_STATUS } from "./types";
import { HttpError, str } from "./http";
import { normalizePhone } from "./phone";

/**
 * Acesso aos dados no Supabase. Recebe o cliente com a sessão de quem
 * fez a requisição, então tudo passa pelas regras de acesso (RLS).
 * O banco usa snake_case; o app usa camelCase.
 */
export type Db = SupabaseClient;
type Row = Record<string, unknown>;

/* ---------------- erros e utilidades ---------------- */

export function dbError(e: PostgrestError | null | undefined): HttpError {
  if (!e) return new HttpError("Erro desconhecido no banco.", 500);
  if (e.code === "PGRST116") return new HttpError("Registro não encontrado.", 404);
  if (e.code === "42501") return new HttpError("Sem permissão. Seu cadastro precisa estar liberado.", 403);
  if (e.code === "23503") return new HttpError("Registro relacionado não encontrado (perfil, campanha ou contato).", 400);
  if (e.code === "23505") return new HttpError("Registro duplicado.", 409);
  if (e.code === "23514") return new HttpError("Valor inválido para o banco.", 400);
  console.error("Supabase:", e);
  return new HttpError(`Erro no banco: ${e.message}`, 500);
}

function must<T>(res: { data: T | null; error: PostgrestError | null }): NonNullable<T> {
  if (res.error) throw dbError(res.error);
  return res.data as NonNullable<T>;
}

/** Lê todas as linhas, de 1000 em 1000 (limite padrão da API do Supabase). */
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>,
  size = 1000,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const rows = must(await page(from, from + size - 1)) ?? [];
    out.push(...rows);
    if (rows.length < size) return out;
  }
}

function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const s = (v: unknown) => (typeof v === "string" ? v : "");

/* ---------------- conversões banco <-> app ---------------- */

export const toProfile = (r: Row): Profile => ({
  id: s(r.id),
  name: s(r.name),
  role: s(r.role),
  company: s(r.company),
  phone: s(r.phone),
  context: s(r.context),
  style: s(r.style),
  sampleMessage: s(r.sample_message),
  signature: s(r.signature),
  createdAt: s(r.created_at),
  updatedAt: s(r.updated_at),
});

export const toContact = (r: Row): Contact => ({
  id: s(r.id),
  name: s(r.name),
  phone: s(r.phone),
  email: s(r.email),
  company: s(r.company),
  jobTitle: s(r.job_title),
  notes: s(r.notes),
  extra: (r.extra && typeof r.extra === "object" ? r.extra : {}) as Record<string, string>,
  createdAt: s(r.created_at),
  updatedAt: s(r.updated_at),
});

export const toCampaign = (r: Row): Campaign => ({
  id: s(r.id),
  name: s(r.name),
  goal: s(r.goal),
  tone: s(r.tone),
  maxChars: Number(r.max_chars) || 450,
  instructions: s(r.instructions),
  defaultProfileId: (r.default_profile_id as string | null) ?? null,
  createdAt: s(r.created_at),
  updatedAt: s(r.updated_at),
});

export const toMessage = (r: Row): CampaignMessage => ({
  id: s(r.id),
  campaignId: s(r.campaign_id),
  contactId: s(r.contact_id),
  profileId: (r.profile_id as string | null) ?? null,
  body: s(r.body),
  status: (s(r.status) || "pendente") as MessageStatus,
  aiGenerated: Boolean(r.ai_generated),
  generatedWithProfileId: (r.generated_with_profile_id as string | null) ?? null,
  sentAt: (r.sent_at as string | null) ?? null,
  createdAt: s(r.created_at),
  updatedAt: s(r.updated_at),
});

/* ---------------- validação de entrada ---------------- */

function sanitizeExtra(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Row)) {
    const key = str(k, 80);
    if (key) out[key] = typeof val === "string" ? val.trim().slice(0, 2000) : String(val ?? "");
  }
  return out;
}

/** Campos de perfil enviados pelo app -> colunas do banco (só os presentes). */
export function profileRow(input: Row, creating: boolean): Row {
  const map: [string, string, number][] = [
    ["name", "name", 120], ["role", "role", 300], ["company", "company", 200], ["phone", "phone", 40],
    ["context", "context", 4000], ["style", "style", 2000], ["sampleMessage", "sample_message", 2000],
    ["signature", "signature", 200],
  ];
  const row: Row = {};
  for (const [k, col, max] of map) if (k in input) row[col] = str(input[k], max);
  if ((creating || "name" in input) && !row.name) throw new HttpError("O perfil precisa de um nome.");
  return row;
}

/** Contato validado, no formato do banco (sem id). */
export function contactRow(input: Row, base?: Contact): Row {
  const pick = (k: keyof Contact, max: number) =>
    k in input ? str(input[k], max) : ((base?.[k] as string | undefined) ?? "");
  const row = {
    name: pick("name", 160),
    phone: pick("phone", 40),
    email: pick("email", 200),
    company: pick("company", 200),
    job_title: pick("jobTitle", 160),
    notes: pick("notes", 4000),
    extra: "extra" in input ? sanitizeExtra(input.extra) : (base?.extra ?? {}),
  };
  if (!row.name && !row.phone && !row.email) throw new HttpError("O contato precisa de nome, telefone ou e-mail.");
  return row;
}

export function campaignRow(input: Row, creating: boolean): Row {
  const row: Row = {};
  if ("name" in input) row.name = str(input.name, 160);
  if ("goal" in input) row.goal = str(input.goal, 3000);
  if ("tone" in input) row.tone = str(input.tone, 120) || "Próximo e caloroso";
  if ("instructions" in input) row.instructions = str(input.instructions, 3000);
  if ("maxChars" in input) {
    const n = Number(input.maxChars);
    if (Number.isFinite(n)) row.max_chars = Math.min(1500, Math.max(120, Math.round(n)));
  }
  if ("defaultProfileId" in input) row.default_profile_id = str(input.defaultProfileId, 80) || null;
  if ((creating || "name" in input) && !row.name) throw new HttpError("A campanha precisa de um nome.");
  return row;
}

/** Chave para achar duplicados: telefone normalizado ou e-mail. */
export function contactKey(c: { phone: string; email: string }): string | null {
  const p = normalizePhone(c.phone);
  if (p) return "p:" + p;
  const e = c.email.trim().toLowerCase();
  return e ? "e:" + e : null;
}

/* ---------------- perfis ---------------- */

export async function listProfiles(db: Db): Promise<Profile[]> {
  const rows = must(await db.from("sender_profiles").select("*").order("name"));
  return (rows ?? []).map(toProfile);
}

export async function createProfile(db: Db, input: Row): Promise<Profile> {
  return toProfile(must(await db.from("sender_profiles").insert(profileRow(input, true)).select().single()));
}

export async function updateProfile(db: Db, id: string, input: Row): Promise<Profile> {
  return toProfile(must(await db.from("sender_profiles").update(profileRow(input, false)).eq("id", id).select().single()));
}

export async function deleteProfile(db: Db, id: string) {
  const rows = must(await db.from("sender_profiles").delete().eq("id", id).select("id"));
  if (!rows?.length) throw new HttpError("Perfil não encontrado.", 404);
}

/* ---------------- contatos ---------------- */

export async function listContacts(db: Db) {
  const rows = await fetchAll<Row>((from, to) =>
    db
      .from("contacts")
      .select("*, campaign_messages(campaign_id, campaigns(id, name))")
      .order("name")
      .order("id")
      .range(from, to),
  );
  return rows.map((r) => ({
    ...toContact(r),
    campaigns: ((r.campaign_messages as Row[] | null) ?? [])
      .map((m) => m.campaigns as Row | null)
      .filter((c): c is Row => !!c)
      .map((c) => ({ id: s(c.id), name: s(c.name) })),
  }));
}

export async function createContact(db: Db, input: Row): Promise<Contact> {
  return toContact(must(await db.from("contacts").insert(contactRow(input)).select().single()));
}

export async function updateContact(db: Db, id: string, input: Row): Promise<Contact> {
  const current = must(await db.from("contacts").select("*").eq("id", id).single());
  return toContact(must(await db.from("contacts").update(contactRow(input, toContact(current))).eq("id", id).select().single()));
}

export async function deleteContacts(db: Db, ids: string[]): Promise<number> {
  let n = 0;
  for (const part of chunks(ids, 200)) {
    const rows = must(await db.from("contacts").delete().in("id", part).select("id"));
    n += rows?.length ?? 0;
  }
  return n;
}

/** Junta dados novos num contato existente sem apagar o que já havia. */
function mergeRows(existing: Row, incoming: Row): Row {
  const pick = (a: unknown, b: unknown) => (s(b) ? s(b) : s(a));
  const extraIn = Object.fromEntries(Object.entries((incoming.extra as Row) ?? {}).filter(([, v]) => v));
  return {
    ...existing,
    name: pick(existing.name, incoming.name),
    phone: pick(existing.phone, incoming.phone),
    email: pick(existing.email, incoming.email),
    company: pick(existing.company, incoming.company),
    job_title: pick(existing.job_title, incoming.job_title),
    notes: pick(existing.notes, incoming.notes),
    extra: { ...((existing.extra as Row) ?? {}), ...extraIn },
  };
}

/**
 * Importa contatos já mapeados pelo navegador.
 * Duplicados (mesmo telefone ou e-mail) são atualizados ou ignorados.
 */
export async function importContacts(
  db: Db,
  rows: Row[],
  opts: { campaignId?: string; updateExisting: boolean },
) {
  if (opts.campaignId) await getCampaignRow(db, opts.campaignId);

  const existing = await fetchAll<Row>((from, to) =>
    db.from("contacts").select("id, name, phone, email, company, job_title, notes, extra").order("id").range(from, to),
  );
  const byKey = new Map<string, Row>();
  for (const c of existing) {
    const k = contactKey({ phone: s(c.phone), email: s(c.email) });
    if (k && !byKey.has(k)) byKey.set(k, c);
  }

  const toInsert = new Map<string, Row>();
  const toUpdate = new Map<string, Row>();
  const touched = new Set<string>();
  let skipped = 0, invalid = 0;

  for (const raw of rows) {
    let incoming: Row;
    try {
      incoming = contactRow(raw);
    } catch {
      invalid++;
      continue;
    }
    const k = contactKey({ phone: s(incoming.phone), email: s(incoming.email) });
    const found = k ? byKey.get(k) : undefined;
    if (found) {
      const id = s(found.id);
      if (opts.updateExisting) {
        const merged = mergeRows(found, incoming);
        byKey.set(k!, merged);
        if (toInsert.has(id)) toInsert.set(id, merged);
        else toUpdate.set(id, merged);
      } else skipped++;
      touched.add(id);
    } else {
      const id = crypto.randomUUID();
      const row = { id, ...incoming };
      toInsert.set(id, row);
      if (k) byKey.set(k, row);
      touched.add(id);
    }
  }

  for (const part of chunks([...toInsert.values()], 500)) must(await db.from("contacts").insert(part));
  for (const part of chunks([...toUpdate.values()], 500)) must(await db.from("contacts").upsert(part, { onConflict: "id" }));

  const addedToCampaign = opts.campaignId ? await addContactsToCampaign(db, opts.campaignId, [...touched]) : 0;
  return { created: toInsert.size, updated: toUpdate.size, skipped, invalid, addedToCampaign };
}

/* ---------------- campanhas ---------------- */

async function getCampaignRow(db: Db, id: string): Promise<Row> {
  const row = must(await db.from("campaigns").select("*").eq("id", id).maybeSingle());
  if (!row) throw new HttpError("Campanha não encontrada.", 404);
  return row as Row;
}

export async function listCampaigns(db: Db): Promise<CampaignSummary[]> {
  const rows = must(await db.from("campaign_summaries").select("*").order("created_at", { ascending: false }));
  return (rows ?? []).map((r: Row) => {
    const stats: CampaignStats = {
      total: Number(r.total) || 0,
      withMessage: Number(r.with_message) || 0,
      sent: Number(r.sent) || 0,
      replied: Number(r.replied) || 0,
    };
    return { ...toCampaign(r), stats };
  });
}

export async function createCampaign(db: Db, input: Row): Promise<Campaign> {
  return toCampaign(must(await db.from("campaigns").insert(campaignRow(input, true)).select().single()));
}

export async function updateCampaign(db: Db, id: string, input: Row): Promise<Campaign> {
  return toCampaign(must(await db.from("campaigns").update(campaignRow(input, false)).eq("id", id).select().single()));
}

export async function deleteCampaign(db: Db, id: string) {
  const rows = must(await db.from("campaigns").delete().eq("id", id).select("id"));
  if (!rows?.length) throw new HttpError("Campanha não encontrada.", 404);
}

export async function getCampaignDetail(db: Db, id: string) {
  const campaign = toCampaign(await getCampaignRow(db, id));
  const rows = await fetchAll<Row>((from, to) =>
    db
      .from("campaign_messages")
      .select("*, contact:contacts(*)")
      .eq("campaign_id", id)
      .order("id")
      .range(from, to),
  );
  const messages = rows
    .filter((r) => r.contact)
    .map((r) => ({ ...toMessage(r), contact: toContact(r.contact as Row) }))
    .sort((a, b) => a.contact.name.localeCompare(b.contact.name, "pt-BR"));
  return { campaign, messages };
}

/** Adiciona contatos à campanha, ignorando os que já estão nela. */
export async function addContactsToCampaign(db: Db, campaignId: string, contactIds: string[]): Promise<number> {
  await getCampaignRow(db, campaignId);
  let added = 0;
  for (const part of chunks([...new Set(contactIds)], 500)) {
    const rows = must(
      await db
        .from("campaign_messages")
        .upsert(
          part.map((contact_id) => ({ campaign_id: campaignId, contact_id })),
          { onConflict: "campaign_id,contact_id", ignoreDuplicates: true },
        )
        .select("id"),
    );
    added += rows?.length ?? 0;
  }
  return added;
}

/* ---------------- mensagens ---------------- */

function statusOf(v: unknown): MessageStatus {
  const st = str(v, 40) as MessageStatus;
  if (!MESSAGE_STATUS.some((x) => x.value === st)) throw new HttpError("Status inválido.");
  return st;
}

export async function updateMessage(db: Db, id: string, input: Row): Promise<CampaignMessage> {
  const current = toMessage(must(await db.from("campaign_messages").select("*").eq("id", id).single()));
  const patch: Row = {};
  if ("body" in input) {
    const body = str(input.body, 4000);
    if (body !== current.body) {
      patch.body = body;
      patch.ai_generated = false;
    }
  }
  if ("profileId" in input) patch.profile_id = str(input.profileId, 80) || null;
  if ("status" in input) {
    const st = statusOf(input.status);
    patch.status = st;
    if (st === "pendente") patch.sent_at = null;
    else if (!current.sentAt) patch.sent_at = new Date().toISOString();
  }
  if (!Object.keys(patch).length) return current;
  return toMessage(must(await db.from("campaign_messages").update(patch).eq("id", id).select().single()));
}

/** Atualização em lote de perfil e/ou status. */
export async function updateMessages(db: Db, ids: string[], input: Row): Promise<number> {
  const patch: Row = {};
  let st: MessageStatus | null = null;
  if ("profileId" in input) patch.profile_id = str(input.profileId, 80) || null;
  if ("status" in input) {
    st = statusOf(input.status);
    patch.status = st;
    if (st === "pendente") patch.sent_at = null;
  }
  if (!Object.keys(patch).length) return 0;
  let n = 0;
  for (const part of chunks([...new Set(ids)], 200)) {
    const rows = must(await db.from("campaign_messages").update(patch).in("id", part).select("id"));
    n += rows?.length ?? 0;
    if (st && st !== "pendente") {
      must(await db.from("campaign_messages").update({ sent_at: new Date().toISOString() }).in("id", part).is("sent_at", null));
    }
  }
  return n;
}

export async function deleteMessage(db: Db, id: string) {
  must(await db.from("campaign_messages").delete().eq("id", id));
}

/** Dados que a geração com IA precisa: mensagens, contatos, campanhas e perfis. */
export async function loadForGeneration(db: Db, ids: string[]) {
  const rows = must(
    await db.from("campaign_messages").select("*, contact:contacts(*), campaign:campaigns(*)").in("id", ids),
  ) as Row[];
  const items = rows
    .filter((r) => r.contact && r.campaign)
    .map((r) => ({ message: toMessage(r), contact: toContact(r.contact as Row), campaign: toCampaign(r.campaign as Row) }));
  const profileIds = [
    ...new Set(items.map((i) => i.message.profileId ?? i.campaign.defaultProfileId).filter((x): x is string => !!x)),
  ];
  const profiles = profileIds.length
    ? (must(await db.from("sender_profiles").select("*").in("id", profileIds)) as Row[]).map(toProfile)
    : [];
  return { items, profiles };
}

export async function saveGenerated(db: Db, results: { id: string; message: string; profileId: string }[]) {
  const out: CampaignMessage[] = [];
  for (const r of results) {
    const row = must(
      await db
        .from("campaign_messages")
        .update({ body: r.message, ai_generated: true, generated_with_profile_id: r.profileId })
        .eq("id", r.id)
        .select()
        .maybeSingle(),
    );
    if (row) out.push(toMessage(row as Row));
  }
  return out;
}
