import { mutate } from "@/lib/db";
import { handle, HttpError, json, readBody, str } from "@/lib/http";
import { addContactsToCampaign, contactKey, mergeContact, sanitizeContact } from "@/lib/services";

interface ImportBody {
  contacts?: Record<string, unknown>[];
  campaignId?: string;
  updateExisting?: boolean;
}

/**
 * Importa contatos já mapeados pelo navegador (a partir do CSV).
 * Duplicados (mesmo telefone ou e-mail) são atualizados ou ignorados.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readBody<ImportBody>(req);
    const rows = Array.isArray(body.contacts) ? body.contacts : [];
    if (!rows.length) throw new HttpError("Nenhum contato para importar.");
    if (rows.length > 20000) throw new HttpError("Arquivo grande demais (máximo 20.000 linhas).");
    const campaignId = str(body.campaignId, 80);
    const updateExisting = body.updateExisting !== false;

    const result = await mutate((db) => {
      const byKey = new Map<string, number>();
      db.contacts.forEach((c, i) => {
        const k = contactKey(c);
        if (k) byKey.set(k, i);
      });
      let created = 0, updated = 0, skipped = 0, invalid = 0;
      const touched: string[] = [];
      for (const row of rows) {
        let incoming;
        try {
          incoming = sanitizeContact(row);
        } catch {
          invalid++;
          continue;
        }
        const k = contactKey(incoming);
        const idx = k ? byKey.get(k) : undefined;
        if (idx !== undefined) {
          if (updateExisting) {
            db.contacts[idx] = mergeContact(db.contacts[idx], incoming);
            updated++;
          } else skipped++;
          touched.push(db.contacts[idx].id);
        } else {
          db.contacts.push(incoming);
          if (k) byKey.set(k, db.contacts.length - 1);
          touched.push(incoming.id);
          created++;
        }
      }
      const addedToCampaign = campaignId ? addContactsToCampaign(db, campaignId, touched) : 0;
      return { created, updated, skipped, invalid, addedToCampaign };
    });
    return json(result);
  });
}
