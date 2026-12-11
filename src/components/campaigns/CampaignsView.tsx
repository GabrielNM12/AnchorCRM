"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Campaign, CampaignSummary, Profile } from "@/lib/types";
import { api } from "@/lib/client";
import { useResource } from "@/lib/useResource";
import { Badge, Button, EmptyState, ErrorBox, Loading, Modal, PageHeader, useToast } from "@/components/ui";
import { CampaignForm, EMPTY_CAMPAIGN, type CampaignDraft } from "./CampaignForm";

function Progress({ value, total }: { value: number; total: number }) {
  const pct = total ? Math.round((100 * value) / total) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas" aria-hidden>
      <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function CampaignsView() {
  const campaigns = useResource<CampaignSummary[]>("/api/campaigns");
  const profiles = useResource<Profile[]>("/api/profiles");
  const [draft, setDraft] = useState<CampaignDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const toast = useToast();

  const profileName = (id: string | null) => profiles.data?.find((p) => p.id === id)?.name;

  const create = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const c = await api<Campaign>("/api/campaigns", { method: "POST", body: draft });
      toast("Campanha criada");
      // Fecha o modal antes de sair da tela (senão a próxima página fica bloqueada)
      setDraft(null);
      setSaving(false);
      router.push(`/campanhas/${c.id}`);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const openNew = () => {
    setError(null);
    setDraft({ ...EMPTY_CAMPAIGN, defaultProfileId: profiles.data?.[0]?.id ?? "" });
  };

  return (
    <>
      <PageHeader
        title="Campanhas"
        description="Agrupe contatos em campanhas, gere mensagens personalizadas e acompanhe quem respondeu."
        actions={
          <Button variant="primary" onClick={openNew}>
            Nova campanha
          </Button>
        }
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-8">
        {campaigns.error && <ErrorBox>{campaigns.error}</ErrorBox>}
        {campaigns.loading ? (
          <Loading />
        ) : !campaigns.data?.length ? (
          <EmptyState
            title="Nenhuma campanha ainda"
            action={
              <Button variant="primary" onClick={openNew}>
                Criar campanha
              </Button>
            }
          >
            Caminho sugerido: crie um perfil em <Link href="/perfis" className="text-brand underline">Perfis</Link>, importe os
            contatos em <Link href="/contatos" className="text-brand underline">Contatos</Link> e depois crie a campanha.
          </EmptyState>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {campaigns.data.map((c) => {
              const rate = c.stats.sent ? Math.round((100 * c.stats.replied) / c.stats.sent) : null;
              return (
                <Link
                  key={c.id}
                  href={`/campanhas/${c.id}`}
                  className="group flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 transition hover:border-brand"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold group-hover:text-brand">{c.name}</h3>
                    {profileName(c.defaultProfileId) ? (
                      <Badge tone="violet">{profileName(c.defaultProfileId)}</Badge>
                    ) : (
                      <Badge tone="warn">Sem perfil</Badge>
                    )}
                  </div>
                  {c.goal && <p className="line-clamp-2 text-sm text-muted">{c.goal}</p>}
                  <div className="mt-auto flex flex-col gap-2">
                    <Progress value={c.stats.sent} total={c.stats.total} />
                    <div className="tabular flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      <span>
                        <b className="text-ink">{c.stats.total}</b> contatos
                      </span>
                      <span>
                        <b className="text-ink">{c.stats.sent}</b> enviados
                      </span>
                      <span>
                        <b className="text-ink">{c.stats.replied}</b> responderam{rate !== null ? ` (${rate}%)` : ""}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={!!draft}
        onClose={() => setDraft(null)}
        title="Nova campanha"
        wide
        footer={
          <>
            <Button onClick={() => setDraft(null)}>Cancelar</Button>
            <Button variant="primary" onClick={create} disabled={saving}>
              {saving ? "Criando…" : "Criar campanha"}
            </Button>
          </>
        }
      >
        {error && <div className="mb-4"><ErrorBox>{error}</ErrorBox></div>}
        {draft && <CampaignForm draft={draft} onChange={setDraft} profiles={profiles.data ?? []} onSubmit={create} />}
      </Modal>
    </>
  );
}
