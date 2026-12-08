import { deleteMessage, updateMessage } from "@/lib/data";
import { handle, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

/** Atualiza mensagem, perfil ou status de um contato na campanha. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/messages/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    return json(await updateMessage(await createClient(), id, await readBody(req)));
  });
}

/** Remove o contato da campanha (o contato continua na base). */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/messages/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await deleteMessage(await createClient(), id);
    return json({ ok: true });
  });
}
