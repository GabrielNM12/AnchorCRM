"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import type { Campaign, CampaignDetail, CampaignMessage, CampaignSummary, Profile } from "@/lib/types";
import { api } from "@/lib/client";
import { normKey } from "@/lib/csv";
import { normalizePhone } from "@/lib/phone";
import { useResource } from "@/lib/useResource";
import {
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Input,
  Loading,
  Modal,
  PageHeader,
  Select,
  Stat,
  cx,
  useConfirm,
  useToast,
} from "@/components/ui";
import { ImportCsvModal } from "@/components/contacts/ImportCsvModal";
import { AddContactsModal } from "./AddContactsModal";
import { CampaignForm, campaignToDraft, type CampaignDraft } from "./CampaignForm";
import { MessageCard, type MessageRow } from "./MessageCard";

type Filter = "todos" | "sem_mensagem" | "prontos" | "enviados" | "responderam";
const FILTERS: { v: Filter; l: string }[] = [
  { v: "todos", l: "Todos" },
  { v: "sem_mensagem", l: "Sem mensagem" },
  { v: "prontos", l: "Prontos para enviar" },
  { v: "enviados", l: "Enviados" },
  { v: "responderam", l: "Responderam" },
];
const CHUNK = 6;

const isReady = (m: MessageRow) => !!m.body.trim() && m.status === "pendente" && !!normalizePhone(m.contact.phone);
const isSent = (m: MessageRow) => m.status !== "pendente";
const isReplied = (m: MessageRow) => m.status === "respondeu" || m.status === "reuniao";

export function CampaignDetailView({ id }: { id: string }) {
  const detail = useResource<CampaignDetail>(`/api/campaigns/${id}`);
  const profiles = useResource<Profile[]>("/api/profiles");
  const ai = useResource<{ configured: boolean; model: string }>("/api/status");
  const campaignsList = useResource<CampaignSummary[]>("/api/campaigns");

  const [filter, setFilter] = useState<Filter>("todos");
  const [query, setQuery] = useState("");
  const [redoAll, setRedoAll] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<string | null>(null);
  const [genErrors, setGenErrors] = useState<string[]>([]);
  const stopRef = useRef(false);
  const [bulkProfile, setBulkProfile] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [settings, setSettings] = useState<CampaignDraft | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();
  const { confirm, dialog } = useConfirm();

  const campaign = detail.data?.campaign;
  const messages = useMemo(() => detail.data?.messages ?? [], [detail.data]);
  const profileList = profiles.data ?? [];
  const aiReady = !!ai.data?.configured;
  const generating = progress !== null;

  const counts = useMemo(
    () => ({
      todos: messages.length,
      sem_mensagem: messages.filter((m) => !m.body.trim()).length,
      prontos: messages.filter(isReady).length,
      enviados: messages.filter(isSent).length,
      responderam: messages.filter(isReplied).length,
      validos: messages.filter((m) => normalizePhone(m.contact.phone)).length,
    }),
    [messages],
  );

  const visible = useMemo(() => {
    const q = normKey(query);
    return messages.filter((m) => {
      if (filter === "sem_mensagem" && m.body.trim()) return false;
      if (filter === "prontos" && !isReady(m)) return false;
      if (filter === "enviados" && !isSent(m)) return false;
      if (filter === "responderam" && !isReplied(m)) return false;
      if (q && !normKey(`${m.contact.name} ${m.contact.company}`).includes(q)) return false;
      return true;
    });
  }, [messages, filter, query]);

  /* ---------- atualização local ---------- */
  const mergeMessages = (updated: CampaignMessage[]) => {
    const byId = new Map(updated.map((u) => [u.id, u]));
    detail.setData((d) =>
      d ? { ...d, messages: d.messages.map((m) => (byId.has(m.id) ? { ...m, ...byId.get(m.id)!, contact: m.contact } : m)) } : d,
    );
  };

  const patchMessage = async (msgId: string, patch: Partial<Pick<CampaignMessage, "body" | "status" | "profileId">>) => {
    try {
      const m = await api<CampaignMessage>(`/api/messages/${msgId}`, { method: "PATCH", body: patch });
      mergeMessages([m]);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const removeMessage = async (m: MessageRow) => {
    if (!(await confirm(`Tirar ${m.contact.name || "este contato"} da campanha? O contato continua na base.`))) return;
    try {
      await api(`/api/messages/${m.id}`, { method: "DELETE" });
      detail.setData((d) => (d ? { ...d, messages: d.messages.filter((x) => x.id !== m.id) } : d));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast("Mensagem copiada");
    } catch {
      toast("Não consegui copiar. Selecione o texto e copie manualmente.", "error");
    }
  };

  /* ---------- geração com IA ---------- */
  const generate = async (ids: string[]) => {
    if (!ids.length) return;
    stopRef.current = false;
    setGenErrors([]);
    const errors: string[] = [];
    let ok = 0;
    for (let i = 0; i < ids.length; i += CHUNK) {
      if (stopRef.current) break;
      const chunk = ids.slice(i, i + CHUNK);
      setProgress(ids.length > 1 ? `Escrevendo ${i + 1}–${i + chunk.length} de ${ids.length}…` : "Escrevendo…");
      setBusyIds(new Set(chunk));
      try {
        const r = await api<{ updated: CampaignMessage[]; errors: { id: string; error: string }[] }>("/api/generate", {
          method: "POST",
          body: { messageIds: chunk },
        });
        mergeMessages(r.updated);
        ok += r.updated.length;
        r.errors.forEach((e) => {
          const name = messages.find((m) => m.id === e.id)?.contact.name ?? "contato";
          errors.push(`${name}: ${e.error}`);
        });
      } catch (e) {
        errors.push((e as Error).message);
        break; // não insiste se a API falhou (chave, limite, rede)
      }
    }
    setBusyIds(new Set());
    setProgress(null);
    setGenErrors([...new Set(errors)]);
    if (ok) toast(ok === 1 ? "Mensagem pronta" : `${ok} mensagens prontas`);
  };

  const targets = messages.filter((m) => redoAll || !m.body.trim());

  const applyBulkProfile = async () => {
    const ids = visible.map((m) => m.id);
    if (!ids.length) return;
    try {
      await api("/api/messages", { method: "PATCH", body: { ids, profileId: bulkProfile || null } });
      detail.setData((d) =>
        d ? { ...d, messages: d.messages.map((m) => (ids.includes(m.id) ? { ...m, profileId: bulkProfile || null } : m)) } : d,
      );
      toast(`Perfil aplicado a ${ids.length} contatos`);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  /* ---------- configurações ---------- */
  const saveSettings = async () => {
    if (!settings) return;
    setSettingsError(null);
    try {
      const c = await api<Campaign>(`/api/campaigns/${id}`, { method: "PATCH", body: settings });
      detail.setData((d) => (d ? { ...d, campaign: c } : d));
      setSettings(null);
      toast("Campanha atualizada");
    } catch (e) {
      setSettingsError((e as Error).message);
    }
  };

  const deleteCampaign = async () => {
    if (!(await confirm("Excluir esta campanha? Os contatos continuam na base; as mensagens e status desta campanha são apagados."))) return;
    try {
      await api(`/api/campaigns/${id}`, { method: "DELETE" });
      toast("Campanha excluída");
      // Fecha o modal de configurações antes de sair da tela
      setSettings(null);
      router.push("/campanhas");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  if (detail.loading) return <Loading />;
  if (detail.error || !campaign)
    return (
      <div className="flex flex-col gap-3 px-6 py-10 lg:px-8">
        <ErrorBox>{detail.error ?? "Campanha não encontrada."}</ErrorBox>
        <Link href="/campanhas" className="text-sm text-brand underline">
          Voltar para campanhas
        </Link>
      </div>
    );

  const defaultProfile = profileList.find((p) => p.id === campaign.defaultProfileId);
  const rate = counts.enviados ? `${Math.round((100 * counts.responderam) / counts.enviados)}%` : undefined;

  return (
    <>
      <PageHeader
        back={
          <Link href="/campanhas" className="mb-1 inline-block text-sm text-muted hover:text-brand">
            ← Campanhas
          </Link>
        }
        title={campaign.name}
        description={
          <>
            <span className="block">{campaign.goal || "Sem objetivo definido."}</span>
            <span className="mt-1 block">
              Perfil padrão: <b className="text-ink">{defaultProfile?.name ?? "nenhum"}</b>
            </span>
          </>
        }
        actions={
          <>
            <Button
              onClick={() => {
                setSettingsError(null);
                setSettings(campaignToDraft(campaign));
              }}
            >
              Configurações
            </Button>
            <Button onClick={() => setImportOpen(true)}>Importar planilha</Button>
            <Button variant="primary" onClick={() => setAddOpen(true)}>
              Adicionar contatos
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-5 px-6 py-6 lg:px-8">
        <div className="flex flex-wrap gap-3">
          <Stat label="Contatos" value={counts.todos} />
          <Stat label="Com WhatsApp válido" value={counts.validos} />
          <Stat label="Prontos para enviar" value={counts.prontos} />
          <Stat label="Enviados" value={counts.enviados} />
          <Stat label="Responderam" value={counts.responderam} sub={rate} />
        </div>

        {messages.length > 0 && (
          <Card className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" onClick={() => generate(targets.map((m) => m.id))} disabled={!aiReady || generating || !targets.length}>
                {generating ? "Gerando…" : targets.length ? `Gerar com IA (${targets.length})` : "Todos já têm mensagem"}
              </Button>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={redoAll} onChange={(e) => setRedoAll(e.target.checked)} />
                Refazer também as que já têm mensagem
              </label>
              {generating && (
                <>
                  <span className="text-sm text-brand">{progress}</span>
                  <Button size="sm" onClick={() => (stopRef.current = true)}>
                    Parar
                  </Button>
                </>
              )}
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <label htmlFor="bulk-profile" className="text-sm text-muted">
                  Perfil para os {visible.length} da lista
                </label>
                <Select id="bulk-profile" value={bulkProfile} onChange={(e) => setBulkProfile(e.target.value)} className="w-auto py-1.5 text-[13px]">
                  <option value="">Padrão da campanha</option>
                  {profileList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
                <Button size="sm" onClick={applyBulkProfile} disabled={!visible.length}>
                  Aplicar
                </Button>
              </div>
            </div>
            {!ai.loading && !aiReady && (
              <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn">
                A IA está desligada. Coloque sua chave da API do Claude em <code>ANTHROPIC_API_KEY</code> no arquivo <code>.env.local</code> e
                reinicie o servidor. Enquanto isso, dá para escrever as mensagens à mão.
              </p>
            )}
            {!defaultProfile && profileList.length > 0 && (
              <p className="text-sm text-muted">Dica: defina um perfil padrão em Configurações para não precisar escolher em cada contato.</p>
            )}
            {!profileList.length && (
              <p className="text-sm text-warn">
                Crie um perfil em <Link href="/perfis" className="underline">Perfis</Link> para a IA saber em nome de quem escrever.
              </p>
            )}
            {genErrors.length > 0 && (
              <ErrorBox>
                <ul className="list-inside list-disc">
                  {genErrors.slice(0, 6).map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </ErrorBox>
            )}
          </Card>
        )}

        {messages.length === 0 ? (
          <EmptyState
            title="Nenhum contato nesta campanha"
            action={
              <div className="flex gap-2">
                <Button onClick={() => setImportOpen(true)}>Importar planilha</Button>
                <Button variant="primary" onClick={() => setAddOpen(true)}>
                  Adicionar da base
                </Button>
              </div>
            }
          >
            Adicione contatos que já estão na base ou importe uma planilha (Excel ou CSV) direto para esta campanha.
          </EmptyState>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {FILTERS.map((f) => (
                  <button
                    key={f.v}
                    type="button"
                    aria-pressed={filter === f.v}
                    onClick={() => setFilter(f.v)}
                    className={cx(
                      "rounded-full border px-3 py-1 text-[13px] font-medium",
                      filter === f.v ? "border-navy bg-navy text-white" : "border-line bg-surface hover:border-muted",
                    )}
                  >
                    {f.l}
                    <span className="tabular ml-1.5 opacity-70">{counts[f.v]}</span>
                  </button>
                ))}
              </div>
              <Input
                type="search"
                aria-label="Buscar na campanha"
                placeholder="Buscar nome ou empresa"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="max-w-60"
              />
            </div>

            <div className="flex flex-col gap-3">
              {visible.map((m) => (
                <MessageCard
                  key={m.id}
                  msg={m}
                  campaign={campaign}
                  profiles={profileList}
                  busy={busyIds.has(m.id)}
                  aiReady={aiReady && !generating}
                  onPatch={(p) => patchMessage(m.id, p)}
                  onRegenerate={() => generate([m.id])}
                  onRemove={() => removeMessage(m)}
                  onCopy={copy}
                />
              ))}
              {!visible.length && <p className="py-8 text-center text-sm text-muted">Nenhum contato neste filtro.</p>}
            </div>
          </>
        )}

        <p className="max-w-[80ch] text-xs text-muted">
          O botão &quot;Abrir no WhatsApp&quot; abre a conversa com o texto pronto no WhatsApp que estiver logado no aparelho:
          confira se é o do perfil escolhido. O envio continua manual, o que evita bloqueio do número e garante que cada
          mensagem seja revisada antes de sair.
        </p>
      </div>

      {addOpen && (
        <AddContactsModal
          campaignId={id}
          existingContactIds={new Set(messages.map((m) => m.contactId))}
          onClose={() => setAddOpen(false)}
          onAdded={(n) => {
            toast(n ? `${n} contatos adicionados` : "Nenhum contato novo");
            detail.reload();
          }}
        />
      )}

      <ImportCsvModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onDone={() => detail.reload()}
        campaigns={campaignsList.data ?? []}
        defaultCampaignId={id}
      />

      <Modal
        open={!!settings}
        onClose={() => setSettings(null)}
        title="Configurações da campanha"
        wide
        footer={
          <>
            <Button variant="danger" onClick={deleteCampaign} className="mr-auto">
              Excluir campanha
            </Button>
            <Button onClick={() => setSettings(null)}>Cancelar</Button>
            <Button variant="primary" onClick={saveSettings}>
              Salvar
            </Button>
          </>
        }
      >
        {settingsError && <div className="mb-4"><ErrorBox>{settingsError}</ErrorBox></div>}
        {settings && <CampaignForm draft={settings} onChange={setSettings} profiles={profileList} onSubmit={saveSettings} />}
      </Modal>
      {dialog}
    </>
  );
}
