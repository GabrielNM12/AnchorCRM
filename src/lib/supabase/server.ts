import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { MISSING_ENV_MESSAGE, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from "./env";

/**
 * Cliente do Supabase no servidor, com a sessão de quem fez a requisição.
 * Todas as consultas passam pelas regras de acesso (RLS) do banco.
 */
export async function createClient() {
  if (!supabaseConfigured()) throw new Error(MISSING_ENV_MESSAGE);
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado de um Server Component: o proxy já renova a sessão.
        }
      },
    },
  });
}
