/** Normaliza UM número: só dígitos, com DDI. Retorna null se não parecer válido. */
function normalizeOne(raw: string): string | null {
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return null;
  let d: string | null = null;
  if (digits.length === 10 || digits.length === 11) d = "55" + digits;
  else if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) d = digits;
  else if (!digits.startsWith("55") && digits.length >= 11 && digits.length <= 15) d = digits;
  if (!d) return null;
  // números de preenchimento, como 48000000000 ou 48999999999
  if (d.startsWith("55") && new Set(d.slice(4)).size <= 2) return null;
  return d;
}

const isBrazilMobile = (d: string) => d.startsWith("55") && d.length === 13 && d[4] === "9";

/** Separa um campo que pode ter vários números ("4834371699, 48996839910"). */
function splitNumbers(raw: string): string[] {
  const parts: string[] = [];
  for (const part of raw.split(/[,;/|]|\s+(?:e|ou)\s+/i)) {
    // "4834371699 48996839910" (sem vírgula): separa por espaço só quando há dígitos demais
    if (part.replace(/\D/g, "").length > 13) parts.push(...part.trim().split(/\s+/));
    else parts.push(part);
  }
  return parts.map((p) => p.trim()).filter(Boolean);
}

/**
 * Normaliza um telefone para o formato do wa.me (só dígitos, com DDI).
 * Números brasileiros sem DDI (10 ou 11 dígitos) recebem 55 na frente.
 * Se o campo tiver mais de um número, usa o primeiro celular; se não houver
 * celular, o primeiro número válido. Retorna null quando nenhum é válido.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  const valid = splitNumbers(String(raw ?? ""))
    .map(normalizeOne)
    .filter((d): d is string => !!d);
  return valid.find(isBrazilMobile) ?? valid[0] ?? null;
}

/** true quando o campo traz mais de um número de telefone. */
export function hasMultiplePhones(raw: string | null | undefined): boolean {
  return splitNumbers(String(raw ?? "")).filter((p) => normalizeOne(p)).length > 1;
}

export function formatPhone(raw: string | null | undefined): string {
  const p = normalizePhone(raw);
  if (!p) return String(raw ?? "");
  if (p.startsWith("55") && p.length === 13)
    return `+55 (${p.slice(2, 4)}) ${p.slice(4, 9)}-${p.slice(9)}`;
  if (p.startsWith("55") && p.length === 12)
    return `+55 (${p.slice(2, 4)}) ${p.slice(4, 8)}-${p.slice(8)}`;
  return "+" + p;
}

export function whatsappLink(phone: string, text: string): string | null {
  const p = normalizePhone(phone);
  if (!p) return null;
  return `https://wa.me/${p}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
