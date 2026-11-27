import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { Campaign, Contact, Profile } from "./types";
import { shareableExtras } from "./privacy";

/**
 * Cliente da API do Claude (Anthropic), via SDK oficial.
 * Configure no .env.local:
 *   ANTHROPIC_API_KEY=sk-ant-...
 *   ANTHROPIC_MODEL=claude-sonnet-5-5   (opcional; ex.: claude-haiku-5-5 para custo menor)
 */
const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const TIMEOUT_MS = Number(process.env.ANTHROPIC_TIMEOUT_MS || 120_000);
const PROVIDER = "Claude";

export function aiStatus() {
  return { configured: Boolean(process.env.ANTHROPIC_API_KEY), model: MODEL, provider: PROVIDER };
}

export class AiError extends Error {
  constructor(message: string, public status = 500) {
    super(message);
  }
}

let client: Anthropic | null = null;
function getClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new AiError(
      "A chave da API do Claude não está configurada. Defina ANTHROPIC_API_KEY no arquivo .env.local e reinicie o servidor.",
      503,
    );
  }
  // O SDK já repete sozinho chamadas com falha temporária (rede, 429, 5xx)
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: TIMEOUT_MS, maxRetries: 2 });
  return client;
}

function explain(err: unknown): AiError {
  if (err instanceof Anthropic.APIConnectionError)
    return new AiError(`Não consegui falar com a API do Claude: ${err.message}`, 502);
  if (err instanceof Anthropic.APIError) {
    const detail = (err.message || "").slice(0, 300);
    const hint =
      err.status === 401
        ? "Confira se a ANTHROPIC_API_KEY está correta."
        : err.status === 403
          ? "A chave não tem permissão para este uso."
          : err.status === 404
            ? `Confira se o modelo "${MODEL}" existe (ANTHROPIC_MODEL).`
            : err.status === 429
              ? "Limite de uso atingido; espere um pouco e tente de novo."
              : err.status === 400 && /credit|balance/i.test(detail)
                ? "Sem créditos na conta: adicione em platform.claude.com, em Billing."
                : err.status && err.status >= 500
                  ? "A API está instável no momento; tente de novo em instantes."
                  : "";
    return new AiError(`A API do Claude respondeu ${err.status ?? "com erro"}. ${hint} ${detail}`.trim(), err.status === 429 ? 429 : 502);
  }
  return new AiError(`Erro ao chamar a IA: ${(err as Error).message}`, 502);
}

/** Pede ao Claude uma resposta em JSON que segue o schema informado. */
async function askJson(system: string, user: string, schema: Record<string, unknown>): Promise<string> {
  const anthropic = getClient();
  let res: Anthropic.Message;
  try {
    res = await anthropic.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { format: { type: "json_schema", schema } },
    });
  } catch (err) {
    throw explain(err);
  }
  if (res.stop_reason === "max_tokens")
    throw new AiError("A resposta da IA foi cortada por ser longa demais. Tente com menos contatos ou mensagens mais curtas.", 502);
  if (res.stop_reason === "refusal")
    throw new AiError("O Claude recusou escrever estas mensagens. Revise o objetivo e as instruções da campanha.", 422);
  const text = res.content.find((b) => b.type === "text");
  if (!text || text.type !== "text" || !text.text.trim()) throw new AiError("A API do Claude respondeu sem conteúdo.", 502);
  return text.text;
}

const MESSAGES_SCHEMA = {
  type: "object",
  properties: {
    mensagens: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, mensagem: { type: "string" } },
        required: ["id", "mensagem"],
        additionalProperties: false,
      },
    },
  },
  required: ["mensagens"],
  additionalProperties: false,
};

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
  // telefone, e-mail, documentos e endereço nunca vão para a IA
  for (const [k, v] of shareableExtras(c.extra)) o[k] = v.trim();
  return o;
}

export async function writeMessages(args: {
  campaign: Campaign;
  profile: Profile;
  items: { id: string; contact: Contact }[];
}): Promise<{ id: string; message: string }[]> {
  const { campaign, profile, items } = args;

  const system =
    "Você escreve mensagens de WhatsApp para reativar contatos antigos de forma pessoal e humana.";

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
    "Devolva uma mensagem para cada contato, usando o mesmo id recebido.",
  ].join("\n");

  const text = await askJson(system, user, MESSAGES_SCHEMA);

  const ids = new Set(items.map((i) => i.id));
  return parseJsonArray(text)
    .map((x) => x as { id?: unknown; mensagem?: unknown; message?: unknown })
    .map((x) => ({ id: String(x.id ?? ""), message: String(x.mensagem ?? x.message ?? "").trim() }))
    .filter((x) => ids.has(x.id) && x.message);
}
