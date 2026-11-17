import "server-only";
import { AiError } from "./ai";

export class HttpError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export function json<T>(data: T, status = 200) {
  return Response.json(data, { status });
}

/** Envolve um handler e transforma erros em respostas JSON { error }. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError || err instanceof AiError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error(err);
    return Response.json({ error: "Erro inesperado no servidor." }, { status: 500 });
  }
}

export async function readBody<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError("Corpo da requisição inválido (JSON esperado).");
  }
}

export const str = (v: unknown, max = 5000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
