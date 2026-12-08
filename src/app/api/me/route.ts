import { connection } from "next/server";
import { handle, HttpError, json } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";

/** Quem está logado (nome e e-mail para a barra lateral). */
export async function GET() {
  await connection();
  return handle(async () => {
    const db = await createClient();
    const { data } = await db.auth.getClaims();
    const id = data?.claims?.sub as string | undefined;
    if (!id) throw new HttpError("Sessão expirada.", 401);
    const { data: me } = await db.from("app_users").select("email, name, approved").eq("id", id).maybeSingle();
    return json({ id, email: me?.email ?? (data?.claims?.email as string) ?? "", name: me?.name ?? "", approved: !!me?.approved });
  });
}
