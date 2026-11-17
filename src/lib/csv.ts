"use client";

import Papa from "papaparse";

export interface ParsedCsv {
  columns: string[];
  rows: Record<string, string>[];
}

/** Lê o arquivo como UTF-8 e, se falhar, como Windows-1252 (padrão do Excel no Brasil). */
export async function readFileText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

export function parseCsv(text: string): ParsedCsv {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });
  const columns = (res.meta.fields ?? []).filter(Boolean);
  const rows = res.data
    .map((r) => {
      const o: Record<string, string> = {};
      for (const c of columns) o[c] = r[c] == null ? "" : String(r[c]).trim();
      return o;
    })
    .filter((r) => Object.values(r).some(Boolean));
  return { columns, rows };
}

export const normKey = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

export type MappedField = "name" | "phone" | "email" | "company" | "jobTitle" | "notes";

export const FIELD_LABELS: Record<MappedField, string> = {
  name: "Nome",
  phone: "WhatsApp / telefone",
  email: "E-mail",
  company: "Empresa",
  jobTitle: "Cargo",
  notes: "Observações",
};

const GUESS: Record<MappedField, RegExp> = {
  name: /^(nome|name|contato|cliente|responsavel|nome_completo)$|^nome/,
  phone: /(whats|celular|telefone|fone|phone|^tel|^cel)/,
  email: /mail/,
  company: /(empresa|company|organizacao|companhia|razao_social)/,
  jobTitle: /(cargo|funcao|title|position)/,
  notes: /(observ|obs$|^obs_|notas|notes|comentario)/,
};

export function guessMapping(columns: string[]): Record<MappedField, string> {
  const used = new Set<string>();
  const out = {} as Record<MappedField, string>;
  (Object.keys(GUESS) as MappedField[]).forEach((f) => {
    const col = columns.find((c) => !used.has(c) && GUESS[f].test(normKey(c))) ?? "";
    if (col) used.add(col);
    out[f] = col;
  });
  return out;
}
