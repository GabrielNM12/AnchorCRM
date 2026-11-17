import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { Database } from "./types";

/**
 * Armazenamento simples em um arquivo JSON local.
 * Bom para começar e para uso de uma pessoa/equipe pequena.
 * Para trocar por um banco (Postgres, SQLite…), basta reimplementar
 * readDb() e mutate() mantendo as mesmas assinaturas.
 */
const DATA_FILE = process.env.DATA_FILE
  ? path.resolve(/*turbopackIgnore: true*/ process.env.DATA_FILE)
  : path.join(process.cwd(), "data", "anchorcrm.json");

const EMPTY: Database = {
  version: 1,
  profiles: [],
  contacts: [],
  campaigns: [],
  messages: [],
};

let queue: Promise<unknown> = Promise.resolve();

async function load(): Promise<Database> {
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<Database>;
    return { ...EMPTY, ...parsed, version: 1 };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(EMPTY);
    throw err;
  }
}

async function save(db: Database) {
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(DATA_FILE), { recursive: true });
  await fs.writeFile(/*turbopackIgnore: true*/ DATA_FILE, JSON.stringify(db, null, 2), "utf8");
}

export async function readDb(): Promise<Database> {
  await queue.catch(() => undefined);
  return load();
}

/** Lê, altera e grava o banco em sequência (sem escritas simultâneas). */
export function mutate<T>(fn: (db: Database) => T | Promise<T>): Promise<T> {
  const run = queue.catch(() => undefined).then(async () => {
    const db = await load();
    const result = await fn(db);
    await save(db);
    return result;
  });
  queue = run;
  return run;
}

export const newId = () => randomUUID();
export const now = () => new Date().toISOString();
