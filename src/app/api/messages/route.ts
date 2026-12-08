import { updateMessages } from "@/lib/data";
import { handle, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

/** Atualização em lote: { ids: string[], profileId?, status? } */
export async function PATCH(req: Request) {
  return handle(async () => {
    const body = await readBody<{ ids?: unknown; profileId?: unknown; status?: unknown }>(req);
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    const patch: Record<string, unknown> = {};
    if ("profileId" in body) patch.profileId = body.profileId;
    if ("status" in body) patch.status = body.status;
    return json({ updated: await updateMessages(await createClient(), ids, patch) });
  });
}
