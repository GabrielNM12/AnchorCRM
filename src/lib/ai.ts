import "server-only";
import type { Campaign, Contact, Profile } from "./types";

/**
 * Cliente da API do Grok (xAI). A API é compatível com o formato da OpenAI
 * (POST /chat/completions). Configure no .env.local:
 *   XAI_API_KEY=xai-...
 *   XAI_MODEL=grok-4.7            (opcional)
 *   XAI_BASE_URL=https://api.x.ai/v1   (opcional)
 */
const BASE_URL = (process.env.XAI_BASE_URL || "https://api.x.ai/v1").replace(/\/+$/, "");
const MODEL = process.env.XAI_MODEL || "grok-4.7";
const TIMEOUT_MS = Number(process.env.XAI_TIMEOUT_MS || 120_000);

export function aiStatus() {
  return { configured: Boolean(process.env.XAI_API_KEY), model: MODEL, provider: "Grok (xAI)" };
}

export class AiError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function chat(messages: ChatMessage[]): Promise<string> {
  const key = process.env.XAI_API_KEY;
  if (!key) {
    throw new AiError(
      "A chave da API do Grok não está configurada. Defina XAI_API_KEY no arquivo .env.local e reinicie o servidor.",
      503,
    );
  }

  const body: Record<string, unknown> = { model: MODEL, messages };
  if (process.env.XAI_TEMPERATURE) body.temperature = Number(process.env.XAI_TEMPERATURE);

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    throw new AiError(`Não consegui falar com a API do Grok: ${(err as Error).message}`, 502);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const hint =
      res.status === 401 || res.status === 403
        ? " Confira se a XAI_API_KEY está correta."
        : res.status === 429
          ? " Limite de uso atingido; espere um pouco e tente de novo."
          : res.status === 404
            ? ` Confira se o modelo "${MODEL}" existe na sua conta (XAI_MODEL).`
            : "";
    throw new AiError(`A API do Grok respondeu ${res.status}.${hint} ${detail.slice(0, 300)}`.trim(), res.status === 429 ? 429 : 502);
  }

  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new AiError("A API do Grok respondeu sem conteúdo.", 502);
  return content;
}

/** Extrai um array JSON de uma resposta que pode vir com texto ou ```json em volta. */
export function parseJsonArray(text: string): unknown[] {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const candidates = [cleaned, cleaned.match(/\[[\s\S]*\]/)?.[0], cleaned.match(/\{[\s\S]*\}/)?.[0]];
  for (const c of candidates) {
    if (!c) continue;
    try {
      const parsed = JSON.parse(c);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === "object") {
        const arr = Object.values(parsed).find(Array.isArray);
        if (arr) return arr as unknown[];
      }
    } catch {
      /* tenta o próximo formato */
    }
  }
  throw new AiError("Não consegui ler a resposta da IA (JSON inválido). Tente de novo.", 502);
}

function profileBlock(p: Profile) {
  return [
    `Nome: ${p.name}`,
    p.role && `Quem é para os contatos: ${p.role}`,
    p.company && `Empresa/parceria que representa agora: ${p.company}`,
    p.context && `Contexto e história com os contatos: ${p.context}`,
    p.style && `Jeito de escrever: ${p.style}`,
    p.sampleMessage && `Exemplo de mensagem escrita por ${p.name} (imite o estilo, não o conteúdo):\n"""${p.sampleMessage}"""`,
    p.signature && `Assinatura a usar no final, se couber: ${p.signature}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function contactPayload(c: Contact, id: string) {
  const o: Record<string, string> = { id };
  if (c.name) o.nome = c.name;
  if (c.company) o.empresa = c.company;
  if (c.jobTitle) o.cargo = c.jobTitle;
  if (c.notes) o.observacoes = c.notes;
  for (const [k, v] of Object.entries(c.extra || {})) {
    // telefone, e-mail e documentos nunca vão para a IA
    if (/(mail|tel|fone|whats|celular|phone|cpf|rg)/i.test(k)) continue;
    if (v && v.trim()) o[k] = v.trim();
  }
  return o;
}

export async function writeMessages(args: {
  campaign: Campaign;
  profile: Profile;
  items: { id: string; contact: Contact }[];
}): Promise<{ id: string; message: string }[]> {
  const { campaign, profile, items } = args;

  const system = [
    "Você escreve mensagens de WhatsApp para reativar contatos antigos de forma pessoal e humana.",
    "Responda sempre somente com JSON válido, sem texto antes ou depois.",
  ].join(" ");

  const user = [
    "QUEM ENVIA",
    profileBlock(profile),
    "",
    "CAMPANHA",
    `Nome: ${campaign.name}`,
    `Objetivo da mensagem: ${campaign.goal || "retomar o contato"}`,
    `Tom: ${campaign.tone}`,
    campaign.instructions && `Instruções extras: ${campaign.instructions}`,
    "",
    "REGRAS",
    `- Português do Brasil, em primeira pessoa, como ${profile.name} escrevendo do próprio WhatsApp.`,
    "- Chame a pessoa pelo primeiro nome.",
    "- Mencione com naturalidade a experiência que tiveram juntos, usando apenas os dados do contato e o contexto de quem envia. Nunca invente pratos, datas, números ou fatos.",
    "- Se os dados indicarem que a pessoa não é quem decide, adapte (por exemplo, peça ajuda para levar a ideia a quem decide).",
    `- No máximo ${campaign.maxChars} caracteres. Sem links, sem hashtags, no máximo 1 emoji.`,
    "- Termine com uma pergunta simples que convide a responder.",
    "- Nada com cara de mensagem em massa: evite \"prezado\", \"venho por meio desta\", ofertas agressivas e maiúsculas para ênfase.",
    "- Varie a abertura e a estrutura entre as mensagens.",
    "",
    "CONTATOS (JSON)",
    JSON.stringify(items.map((i) => contactPayload(i.contact, i.id)), null, 1),
    "",
    'Formato da resposta: um array JSON com um item por contato: [{"id":"<id>","mensagem":"<texto>"}]',
  ].join("\n");

  const text = await chat([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);

  const ids = new Set(items.map((i) => i.id));
  return parseJsonArray(text)
    .map((x) => x as { id?: unknown; mensagem?: unknown; message?: unknown })
    .map((x) => ({ id: String(x.id ?? ""), message: String(x.mensagem ?? x.message ?? "").trim() }))
    .filter((x) => ids.has(x.id) && x.message);
}
