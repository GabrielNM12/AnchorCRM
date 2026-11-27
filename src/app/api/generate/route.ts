import { mutate, now, readDb } from "@/lib/db";
import { writeMessages } from "@/lib/ai";
import { handle, HttpError, json, readBody } from "@/lib/http";
import { effectiveProfileId } from "@/lib/services";
import type { CampaignMessage, Contact } from "@/lib/types";

const MAX_PER_REQUEST = 12;
const BATCH = 6;

/**
 * Gera mensagens com o Claude para os ids informados: { messageIds: string[] }.
 * Cada mensagem é escrita na voz do perfil escolhido para ela
 * (ou do perfil padrão da campanha).
 */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readBody<{ messageIds?: unknown }>(req);
    const ids = Array.isArray(body.messageIds) ? body.messageIds.map(String) : [];
    if (!ids.length) throw new HttpError("Nenhuma mensagem selecionada.");
    if (ids.length > MAX_PER_REQUEST) throw new HttpError(`Envie no máximo ${MAX_PER_REQUEST} por vez.`);

    const db = await readDb();
    const contacts = new Map(db.contacts.map((c) => [c.id, c]));
    const errors: { id: string; error: string }[] = [];
    const groups = new Map<string, { campaignId: string; profileId: string; items: { id: string; contact: Contact }[] }>();

    for (const id of ids) {
      const msg = db.messages.find((m) => m.id === id);
      const campaign = msg && db.campaigns.find((c) => c.id === msg.campaignId);
      const contact = msg && contacts.get(msg.contactId);
      if (!msg || !campaign || !contact) {
        errors.push({ id, error: "Mensagem não encontrada." });
        continue;
      }
      const profileId = effectiveProfileId(msg, campaign);
      if (!profileId || !db.profiles.some((p) => p.id === profileId)) {
        errors.push({ id, error: "Escolha um perfil para esta mensagem." });
        continue;
      }
      const key = campaign.id + "|" + profileId;
      if (!groups.has(key)) groups.set(key, { campaignId: campaign.id, profileId, items: [] });
      groups.get(key)!.items.push({ id, contact });
    }

    const results: { id: string; message: string; profileId: string }[] = [];
    for (const g of groups.values()) {
      const campaign = db.campaigns.find((c) => c.id === g.campaignId)!;
      const profile = db.profiles.find((p) => p.id === g.profileId)!;
      for (let i = 0; i < g.items.length; i += BATCH) {
        const chunk = g.items.slice(i, i + BATCH);
        const out = await writeMessages({ campaign, profile, items: chunk });
        const got = new Set(out.map((o) => o.id));
        out.forEach((o) => results.push({ ...o, profileId: g.profileId }));
        chunk.filter((c) => !got.has(c.id)).forEach((c) => errors.push({ id: c.id, error: "A IA não devolveu mensagem para este contato." }));
      }
    }

    const updated = await mutate((fresh) => {
      const list: CampaignMessage[] = [];
      for (const r of results) {
        const m = fresh.messages.find((x) => x.id === r.id);
        if (!m) continue;
        m.body = r.message;
        m.aiGenerated = true;
        m.generatedWithProfileId = r.profileId;
        m.updatedAt = now();
        list.push(m);
      }
      return list;
    });

    return json({ updated, errors });
  });
}
