/** Traduz as mensagens de erro mais comuns do Supabase Auth. */
export function authErrorMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  if (m.includes("user already registered")) return "Já existe uma conta com este e-mail. Tente entrar.";
  if (m.includes("password should be at least")) return "A senha precisa ter pelo menos 8 caracteres.";
  if (m.includes("rate limit") || m.includes("too many")) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (m.includes("invalid email") || m.includes("unable to validate email")) return "E-mail inválido.";
  if (m.includes("signups not allowed")) return "Novos cadastros estão desativados no Supabase.";
  if (m.includes("failed to fetch") || m.includes("network")) return "Sem conexão com o servidor. Confira sua internet.";
  if (m.includes("should be different from the old password")) return "A nova senha precisa ser diferente da atual.";
  if (m.includes("auth session missing") || m.includes("session_not_found")) return "O link expirou ou já foi usado. Peça um novo.";
  if (m.includes("password should contain") || m.includes("weak password")) return "A senha não atende às regras de segurança. Use letras, números e símbolos.";
  if (m.includes("for security purposes")) return "Aguarde alguns segundos antes de pedir outro link.";
  return message;
}

/** Só aceita caminhos internos em ?next= (evita redirecionar para outro site). */
export function safeNext(next: string | null | undefined, fallback = "/campanhas"): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
