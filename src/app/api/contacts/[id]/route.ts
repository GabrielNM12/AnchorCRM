import { mutate } from "@/lib/db";
import { handle, HttpError, json, readBody } from "@/lib/http";
import { sanitizeContact } from "@/lib/services";

export async function PATCH(req: Request, ctx: RouteContext<"/api/contacts/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const body = await readBody(req);
    const contact = await mutate((db) => {
      const i = db.contacts.findIndex((c) => c.id === id);
      if (i < 0) throw new HttpError("Contato não encontrado.", 404);
      db.contacts[i] = sanitizeContact(body, db.contacts[i]);
      return db.contacts[i];
    });
    return json(contact);
  });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/contacts/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await mutate((db) => {
      if (!db.contacts.some((c) => c.id === id)) throw new HttpError("Contato não encontrado.", 404);
      db.contacts = db.contacts.filter((c) => c.id !== id);
      db.messages = db.messages.filter((m) => m.contactId !== id);
    });
    return json({ ok: true });
  });
}
