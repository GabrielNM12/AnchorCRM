// Copia os dados locais (data/anchorcrm.json) para o Supabase.
//
// Uso (uma vez, no seu computador):
//   1. Rode supabase/schema.sql no Supabase.
//   2. Coloque no .env.local, além das variáveis do app:
//        SUPABASE_SECRET_KEY=...   (Supabase > Project Settings > API Keys > Secret key)
//      Essa chave ignora as regras de acesso: use só aqui, nunca na Vercel nem no navegador.
//   3. npm run migrar
//
// Pode rodar de novo sem duplicar: os registros mantêm o mesmo id.
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

loadEnvLocal();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
const dataFile = process.env.DATA_FILE || path.join(process.cwd(), "data", "anchorcrm.json");

if (!url || !key) {
  console.error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY no .env.local antes de rodar.");
  process.exit(1);
}
if (!fs.existsSync(dataFile)) {
  console.error(`Arquivo não encontrado: ${dataFile}`);
  process.exit(1);
}

const db = JSON.parse(fs.readFileSync(dataFile, "utf8"));
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const profiles = (db.profiles ?? []).map((p) => ({
  id: p.id, name: p.name || "Sem nome", role: p.role ?? "", company: p.company ?? "", phone: p.phone ?? "",
  context: p.context ?? "", style: p.style ?? "", sample_message: p.sampleMessage ?? "", signature: p.signature ?? "",
  created_at: p.createdAt, updated_at: p.updatedAt,
}));
const contacts = (db.contacts ?? []).map((c) => ({
  id: c.id, name: c.name ?? "", phone: c.phone ?? "", email: c.email ?? "", company: c.company ?? "",
  job_title: c.jobTitle ?? "", notes: c.notes ?? "", extra: c.extra ?? {},
  created_at: c.createdAt, updated_at: c.updatedAt,
}));
const profileIds = new Set(profiles.map((p) => p.id));
const campaigns = (db.campaigns ?? []).map((c) => ({
  id: c.id, name: c.name || "Sem nome", goal: c.goal ?? "", tone: c.tone || "Próximo e caloroso",
  max_chars: Math.min(1500, Math.max(120, Number(c.maxChars) || 450)), instructions: c.instructions ?? "",
  default_profile_id: profileIds.has(c.defaultProfileId) ? c.defaultProfileId : null,
  created_at: c.createdAt, updated_at: c.updatedAt,
}));
const contactIds = new Set(contacts.map((c) => c.id));
const campaignIds = new Set(campaigns.map((c) => c.id));
const messages = (db.messages ?? [])
  .filter((m) => contactIds.has(m.contactId) && campaignIds.has(m.campaignId))
  .map((m) => ({
    id: m.id, campaign_id: m.campaignId, contact_id: m.contactId,
    profile_id: profileIds.has(m.profileId) ? m.profileId : null,
    body: m.body ?? "", status: m.status || "pendente", ai_generated: !!m.aiGenerated,
    generated_with_profile_id: profileIds.has(m.generatedWithProfileId) ? m.generatedWithProfileId : null,
    sent_at: m.sentAt ?? null, created_at: m.createdAt, updated_at: m.updatedAt,
  }));

async function upsert(table, rows, onConflict = "id") {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + 500), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  console.log(`✓ ${table}: ${rows.length}`);
}

try {
  await upsert("sender_profiles", profiles);
  await upsert("contacts", contacts);
  await upsert("campaigns", campaigns);
  await upsert("campaign_messages", messages, "campaign_id,contact_id");
  console.log("\nMigração concluída. O arquivo local não foi alterado.");
} catch (e) {
  console.error("\nErro na migração:", e.message);
  process.exit(1);
}
