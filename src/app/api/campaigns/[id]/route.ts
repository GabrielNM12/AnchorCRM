import { connection } from "next/server";
import { deleteCampaign, getCampaignDetail, updateCampaign } from "@/lib/data";
import { handle, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import type { CampaignDetail } from "@/lib/types";

export async function GET(_req: Request, ctx: RouteContext<"/api/campaigns/[id]">) {
  await connection();
  return handle(async () => {
    const { id } = await ctx.params;
    const detail: CampaignDetail = await getCampaignDetail(await createClient(), id);
    return json(detail);
  });
}

export async function PATCH(req: Request, ctx: RouteContext<"/api/campaigns/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    return json(await updateCampaign(await createClient(), id, await readBody(req)));
  });
}

/** Os contatos continuam na base; as mensagens desta campanha são apagadas (regra do banco). */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/campaigns/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await deleteCampaign(await createClient(), id);
    return json({ ok: true });
  });
}
