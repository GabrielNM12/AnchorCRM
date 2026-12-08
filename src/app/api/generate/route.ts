import { writeMessages } from "@/lib/ai";
import { loadForGeneration, saveGenerated } from "@/lib/data";
import { handle, HttpError, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import type { Contact } from "@/lib/types";

const MAX_PER_REQUEST = 12;
const BATCH = 6;

// Chamadas ao Claude podem levar alguns segundos (limite na Vercel)
export const maxDuration = 60;

/**
 * Gera mensagens com o Claude para os ids informados: { messageIds: string[] }.
 * Cada mensagem é escrita na voz do perfil escolhido para ela
 * (ou do perfil padrão da campanha).
 */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readBody<{ messageIds?: unknown }>(req);
    const ids = Array.isArray(body.messageIds) ? [...new Set(body.messageIds.map(String))] : [];
    if (!ids.length) throw new HttpError("Nenhuma mensagem selecionada.");
    if (ids.length > MAX_PER_REQUEST) throw new HttpError(`Envie no máximo ${MAX_PER_REQUEST} por vez.`);

    const db = await createClient();
    const { items, profiles } = await loadForGeneration(db, ids);
    const errors: { id: string; error: string }[] = [];
    const found = new Set(items.map((i) => i.message.id));
    ids.filter((id) => !found.has(id)).forEach((id) => errors.push({ id, error: "Mensagem não encontrada." }));

    const groups = new Map<string, { campaignId: string; profileId: string; items: { id: string; contact: Contact }[] }>();
    for (const it of items) {
      const profileId = it.message.profileId ?? it.campaign.defaultProfileId;
      if (!profileId || !profiles.some((p) => p.id === profileId)) {
        errors.push({ id: it.message.id, error: "Escolha um perfil para esta mensagem." });
        continue;
      }
      const key = it.campaign.id + "|" + profileId;
      if (!groups.has(key)) groups.set(key, { campaignId: it.campaign.id, profileId, items: [] });
      groups.get(key)!.items.push({ id: it.message.id, contact: it.contact });
    }

    const results: { id: string; message: string; profileId: string }[] = [];
    for (const g of groups.values()) {
      const campaign = items.find((i) => i.campaign.id === g.campaignId)!.campaign;
      const profile = profiles.find((p) => p.id === g.profileId)!;
      for (let i = 0; i < g.items.length; i += BATCH) {
        const chunk = g.items.slice(i, i + BATCH);
        const out = await writeMessages({ campaign, profile, items: chunk });
        const got = new Set(out.map((o) => o.id));
        out.forEach((o) => results.push({ ...o, profileId: g.profileId }));
        chunk
          .filter((c) => !got.has(c.id))
          .forEach((c) => errors.push({ id: c.id, error: "A IA não devolveu mensagem para este contato." }));
      }
    }

    const updated = await saveGenerated(db, results);
    return json({ updated, errors });
  });
}
