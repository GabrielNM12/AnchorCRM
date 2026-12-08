import { deleteContacts, updateContact } from "@/lib/data";
import { handle, HttpError, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

export async function PATCH(req: Request, ctx: RouteContext<"/api/contacts/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    return json(await updateContact(await createClient(), id, await readBody(req)));
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/contacts/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    if (!(await deleteContacts(await createClient(), [id]))) throw new HttpError("Contato não encontrado.", 404);
    return json({ ok: true });
  });
}
