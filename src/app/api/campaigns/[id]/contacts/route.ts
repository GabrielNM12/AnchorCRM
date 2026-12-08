import { addContactsToCampaign } from "@/lib/data";
import { handle, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

/** Adiciona contatos à campanha: { contactIds: string[] } */
export async function POST(req: Request, ctx: RouteContext<"/api/campaigns/[id]/contacts">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readBody<{ contactIds?: unknown }>(req);
    const ids = Array.isArray(body.contactIds) ? body.contactIds.map(String) : [];
    return json({ added: await addContactsToCampaign(await createClient(), id, ids) });
  });
}
