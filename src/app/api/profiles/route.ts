import { connection } from "next/server";
import { mutate, readDb } from "@/lib/db";
import { handle, json, readBody } from "@/lib/http";
import { sanitizeProfile } from "@/lib/services";

export async function GET() {
  await connection();
  return handle(async () => {
    const db = await readDb();
    return json([...db.profiles].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const body = await readBody(req);
    const profile = await mutate((db) => {
      const p = sanitizeProfile(body);
      db.profiles.push(p);
      return p;
    });
    return json(profile, 201);
  });
}
