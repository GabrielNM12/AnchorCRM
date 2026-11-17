/**
 * Normaliza um telefone para o formato do wa.me (só dígitos, com DDI).
 * Números brasileiros sem DDI (10 ou 11 dígitos) recebem 55 na frente.
 * Retorna null quando o número não parece válido.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = String(raw ?? "")
    .replace(/\D/g, "")
    .replace(/^0+/, "");
  if (!digits) return null;
  if (digits.length === 10 || digits.length === 11) return "55" + digits;
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) return digits;
  if (!digits.startsWith("55") && digits.length >= 11 && digits.length <= 15) return digits;
  return null;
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
