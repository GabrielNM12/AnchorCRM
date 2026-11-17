import { mutate } from "@/lib/db";
import { handle, json, readBody } from "@/lib/http";
import { updateMessage } from "@/lib/services";

/** Atualização em lote: { ids: string[], profileId?, status? } */
export async function PATCH(req: Request) {
  return handle(async () => {
    const body = await readBody<{ ids?: unknown; profileId?: unknown; status?: unknown }>(req);
    const ids = new Set(Array.isArray(body.ids) ? body.ids.map(String) : []);
    const patch: Record<string, unknown> = {};
    if ("profileId" in body) patch.profileId = body.profileId;
    if ("status" in body) patch.status = body.status;
    const updated = await mutate((db) => {
      let n = 0;
      for (const m of db.messages) {
        if (!ids.has(m.id)) continue;
        updateMessage(db, m, patch);
        n++;
      }
      return n;
    });
    return json({ updated });
  });
}
