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

export interface SheetFile {
  /** Uma entrada por aba (CSV tem uma só). */
  sheets: { name: string; data: ParsedCsv }[];
}

function columnLetter(i: number) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Converte o valor de uma célula do Excel em texto, sem mudar o conteúdo. */
function cellToText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) {
    // O leitor entrega a data/hora da planilha como UTC; arredonda para o minuto
    const d = new Date(Math.round(v.getTime() / 60000) * 60000);
    const p = (n: number) => String(n).padStart(2, "0");
    const date = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
    const time = `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
    return time === "00:00" ? date : `${date} ${time}`;
  }
  return String(v).trim();
}

/** Transforma uma grade (1ª linha = títulos) em colunas + linhas. */
function gridToParsed(grid: unknown[][]): ParsedCsv {
  const start = grid.findIndex((r) => r.some((v) => cellToText(v)));
  if (start < 0) return { columns: [], rows: [] };
  const header = grid[start];
  const width = Math.max(...grid.slice(start).map((r) => r.length));
  const columns: string[] = [];
  for (let i = 0; i < width; i++) {
    let name = cellToText(header[i]) || `Coluna ${columnLetter(i)}`;
    while (columns.includes(name)) name += " (2)";
    columns.push(name);
  }
  const rows = grid
    .slice(start + 1)
    .map((r) => Object.fromEntries(columns.map((c, i) => [c, cellToText(r[i])])))
    .filter((r) => Object.values(r).some(Boolean));
  return { columns, rows };
}

/** Lê CSV/TSV/TXT ou Excel (.xlsx). Para Excel, devolve todas as abas. */
export async function readSpreadsheet(file: File): Promise<SheetFile> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xls")) {
    throw new Error("Arquivos .xls (Excel antigo) não são suportados. No Excel, use Salvar como > .xlsx ou CSV.");
  }
  if (name.endsWith(".xlsx")) {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = await readXlsxFile(file);
    return { sheets: sheets.map((s) => ({ name: s.sheet, data: gridToParsed(s.data as unknown[][]) })) };
  }
  return { sheets: [{ name: file.name, data: parseCsv(await readFileText(file)) }] };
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
