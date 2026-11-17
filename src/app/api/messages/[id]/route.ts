import { mutate } from "@/lib/db";
import { handle, HttpError, json, readBody } from "@/lib/http";
import { updateMessage } from "@/lib/services";

/** Atualiza mensagem, perfil ou status de um contato na campanha. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/messages/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    const msg = await mutate((db) => {
      const m = db.messages.find((x) => x.id === id);
      if (!m) throw new HttpError("Mensagem não encontrada.", 404);
      updateMessage(db, m, body);
      return m;
    });
    return json(msg);
  });
}

/** Remove o contato da campanha (o contato continua na base). */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/messages/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await mutate((db) => {
      db.messages = db.messages.filter((m) => m.id !== id);
    });
    return json({ ok: true });
  });
}
