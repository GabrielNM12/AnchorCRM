import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { MISSING_ENV_MESSAGE, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from "./env";

/** Páginas abertas para quem não está logado. */
const PUBLIC_PATHS = ["/login", "/cadastro", "/auth", "/recuperar-senha", "/nova-senha"];
const PENDING_PATH = "/aguardando-aprovacao";
/** Páginas que qualquer pessoa logada pode abrir, mesmo sem acesso liberado. */
const ANY_USER_PATHS = [PENDING_PATH, "/recuperar-senha", "/nova-senha"];

const startsWithAny = (path: string, list: string[]) =>
  list.some((p) => path === p || path.startsWith(p + "/"));

/**
 * Roda antes de cada requisição:
 * 1. renova a sessão do Supabase (cookies);
 * 2. manda quem não está logado para /login;
 * 3. manda quem está logado mas ainda não foi aprovado para /aguardando-aprovacao;
 * 4. nas rotas /api, responde 401/403 em JSON em vez de redirecionar.
 */
export async function updateSession(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isApi = path.startsWith("/api/");

  if (!supabaseConfigured()) {
    return isApi
      ? NextResponse.json({ error: MISSING_ENV_MESSAGE }, { status: 500 })
      : new NextResponse(`<!doctype html><meta charset="utf-8"><title>AnchorCRM</title><body style="font-family:system-ui;max-width:640px;margin:15vh auto;padding:0 16px;line-height:1.5"><h1>Falta configurar o Supabase</h1><p>${MISSING_ENV_MESSAGE}</p><p>O passo a passo está no README do projeto.</p></body>`, {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Não coloque código entre createServerClient e getClaims (recomendação do Supabase)
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;

  // Redireciona mantendo os cookies de sessão já renovados
  const redirect = (to: string, keepNext = false) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = "";
    if (keepNext && path !== "/") url.searchParams.set("next", path + request.nextUrl.search);
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };
  const json = (status: number, error: string) => {
    const r = NextResponse.json({ error }, { status });
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!userId) {
    if (startsWithAny(path, PUBLIC_PATHS)) return response;
    return isApi ? json(401, "Sessão expirada. Entre de novo.") : redirect("/login", true);
  }

  // O callback de e-mail precisa passar sempre
  if (startsWithAny(path, ["/auth"])) return response;

  const { data: me } = await supabase.from("app_users").select("approved").eq("id", userId).maybeSingle();
  const approved = Boolean(me?.approved);

  if (!approved) {
    if (startsWithAny(path, ANY_USER_PATHS)) return response;
    return isApi ? json(403, "Seu cadastro ainda não foi liberado.") : redirect(PENDING_PATH);
  }

  if (startsWithAny(path, ["/login", "/cadastro", PENDING_PATH])) return redirect("/campanhas");
  return response;
}
