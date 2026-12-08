import { connection } from "next/server";
import { createProfile, listProfiles } from "@/lib/data";
import { handle, json, readBody } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  await connection();
  return handle(async () => json(await listProfiles(await createClient())));
}

export async function POST(req: Request) {
  return handle(async () => json(await createProfile(await createClient(), await readBody(req)), 201));
}
