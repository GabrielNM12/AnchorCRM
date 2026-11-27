/**
 * Campos que nunca vão para a IA (e que não precisam aparecer como contexto):
 * contato (telefone, e-mail), documentos e endereço.
 */
const PRIVATE_TOKENS = new Set([
  "email", "mail", "telefone", "tel", "fone", "celular", "cel", "whatsapp", "whats", "phone",
  "cpf", "cnpj", "rg", "endereco", "logradouro", "rua", "cep", "numero", "complemento",
]);

export function normalizeKey(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

/** true para chaves como "EMAIL", "Telefone 2", "ENDEREÇO", "CEP", "NÚMERO", "Complemento". */
export function isPrivateKey(key: string): boolean {
  const k = normalizeKey(key);
  if (/(mail|telefone|celular|whats|endereco)/.test(k)) return true;
  return k.split("_").some((t) => PRIVATE_TOKENS.has(t));
}

/** true para valores que parecem telefone (10 dígitos ou mais e só números/pontuação). */
export function looksLikePhone(value: string): boolean {
  const v = value.trim();
  return /^[+\d\s().,;/-]+$/.test(v) && v.replace(/\D/g, "").length >= 10;
}

/** Campos extras que podem ir para a IA e para o resumo do contato. */
export function shareableExtras(extra: Record<string, string> | undefined): [string, string][] {
  return Object.entries(extra ?? {}).filter(
    ([k, v]) => v && v.trim() && !isPrivateKey(k) && !looksLikePhone(v),
  );
}
