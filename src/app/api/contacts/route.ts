import { connection } from "next/server";
import { mutate, readDb } from "@/lib/db";
import { handle, json, readBody } from "@/lib/http";
import { sanitizeContact } from "@/lib/services";

export async function GET() {
  await connection();
  return handle(async () => {
    const db = await readDb();
    const campaignsByContact: Record<string, { id: string; name: string }[]> = {};
    const names = new Map(db.campaigns.map((c) => [c.id, c.name]));
    for (const m of db.messages) {
      (campaignsByContact[m.contactId] ??= []).push({ id: m.campaignId, name: names.get(m.campaignId) ?? "" });
    }
    const contacts = [...db.contacts]
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map((c) => ({ ...c, campaigns: campaignsByContact[c.id] ?? [] }));
    return json(contacts);
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const body = await readBody(req);
    const contact = await mutate((db) => {
      const c = sanitizeContact(body);
      db.contacts.push(c);
      return c;
    });
    return json(contact, 201);
  });
}
