import { connection } from "next/server";
import { createContact, deleteContacts, listContacts } from "@/lib/data";
import { handle, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  await connection();
  return handle(async () => json(await listContacts(await createClient())));
}

export async function POST(req: Request) {
  return handle(async () => json(await createContact(await createClient(), await readBody(req)), 201));
}

/** Exclusão em lote: { ids: string[] }. Os contatos saem também das campanhas. */
export async function DELETE(req: Request) {
  return handle(async () => {
    const body = await readBody<{ ids?: unknown }>(req);
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    return json({ deleted: await deleteContacts(await createClient(), ids) });
  });
}
