import { deleteProfile, updateProfile } from "@/lib/data";
import { handle, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(req: Request, ctx: RouteContext<"/api/profiles/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    return json(await updateProfile(await createClient(), id, await readBody(req)));
  });
}

/** Ao excluir, campanhas e mensagens que usavam o perfil ficam sem perfil (regra do banco). */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/profiles/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await deleteProfile(await createClient(), id);
    return json({ ok: true });
  });
}
