import { importContacts } from "@/lib/data";
import { handle, HttpError, json, readBody, str } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

interface ImportBody {
  contacts?: Record<string, unknown>[];
  campaignId?: string;
  updateExisting?: boolean;
}

/**
 * Importa contatos já mapeados pelo navegador (a partir da planilha).
 * Duplicados (mesmo telefone ou e-mail) são atualizados ou ignorados.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const body = await readBody<ImportBody>(req);
    const rows = Array.isArray(body.contacts) ? body.contacts : [];
    if (!rows.length) throw new HttpError("Nenhum contato para importar.");
    if (rows.length > 20000) throw new HttpError("Arquivo grande demais (máximo 20.000 linhas).");
    const result = await importContacts(await createClient(), rows, {
      campaignId: str(body.campaignId, 80) || undefined,
      updateExisting: body.updateExisting !== false,
    });
    return json(result);
  });
}
