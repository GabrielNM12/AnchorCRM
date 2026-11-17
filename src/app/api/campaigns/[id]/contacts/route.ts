import { mutate } from "@/lib/db";
import { handle, json, readBody } from "@/lib/http";
import { addContactsToCampaign } from "@/lib/services";

/** Adiciona contatos à campanha: { contactIds: string[] } */
export async function POST(req: Request, ctx: RouteContext<"/api/campaigns/[id]/contacts">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readBody<{ contactIds?: unknown }>(req);
    const ids = Array.isArray(body.contactIds) ? body.contactIds.map(String) : [];
    const added = await mutate((db) => addContactsToCampaign(db, id, ids));
    return json({ added });
  });
}
