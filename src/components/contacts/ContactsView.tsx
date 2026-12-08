"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { CampaignSummary, Contact } from "@/lib/types";
import { api } from "@/lib/client";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { normKey } from "@/lib/csv";
import { useResource } from "@/lib/useResource";
import {
  Badge,
  Button,
  EmptyState,
  ErrorBox,
  Field,
  Input,
  Loading,
  Modal,
  PageHeader,
  Select,
  useConfirm,
  useToast,
} from "@/components/ui";
import { ImportCsvModal } from "./ImportCsvModal";
import { ContactModal } from "./ContactModal";

type Row = Contact & { campaigns: { id: string; name: string }[] };

export function ContactsView() {
  const contacts = useResource<Row[]>("/api/contacts");
  const campaigns = useResource<CampaignSummary[]>("/api/campaigns");
  const [query, setQuery] = useState("");
  const [onlyNoCampaign, setOnlyNoCampaign] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<{ contact: Contact | null } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [targetCampaign, setTargetCampaign] = useState("");
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const rows = useMemo(() => {
    const q = normKey(query);
    return (contacts.data ?? []).filter((c) => {
      if (onlyNoCampaign && c.campaigns.length) return false;
      if (!q) return true;
      return normKey([c.name, c.company, c.email, c.phone, c.jobTitle].join(" ")).includes(q);
    });
  }, [contacts.data, query, onlyNoCampaign]);

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allSelected) rows.forEach((r) => n.delete(r.id));
      else rows.forEach((r) => n.add(r.id));
      return n;
    });
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const refresh = () => {
    contacts.reload();
    campaigns.reload();
  };

  const addToCampaign = async () => {
    if (!targetCampaign) return;
    try {
      const r = await api<{ added: number }>(`/api/campaigns/${targetCampaign}/contacts`, {
        method: "POST",
        body: { contactIds: [...selected] },
      });
      toast(r.added ? `${r.added} contatos adicionados à campanha` : "Esses contatos já estavam na campanha");
      setAddOpen(false);
      setSelected(new Set());
      refresh();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const removeSelected = async () => {
    if (!(await confirm(`Excluir ${selected.size} contatos? Eles também saem de todas as campanhas.`))) return;
    try {
      const r = await api<{ deleted: number }>("/api/contacts", { method: "DELETE", body: { ids: [...selected] } });
      toast(`${r.deleted} contatos excluídos`);
    } catch (e) {
      toast((e as Error).message, "error");
    }
    setSelected(new Set());
    refresh();
  };

  return (
    <>
      <PageHeader
        title="Contatos"
        description="Sua base de leads. Importe a planilha de quem já participou dos jantares e depois adicione os contatos às campanhas."
        actions={
          <>
            <Button onClick={() => setEditing({ contact: null })}>Novo contato</Button>
            <Button variant="primary" onClick={() => setImportOpen(true)}>
              Importar planilha
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-4 px-6 py-6 lg:px-8">
        {contacts.error && <ErrorBox>{contacts.error}</ErrorBox>}

        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="search"
            aria-label="Buscar contatos"
            placeholder="Buscar por nome, empresa, e-mail…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="max-w-xs"
          />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={onlyNoCampaign} onChange={(e) => setOnlyNoCampaign(e.target.checked)} />
            Só quem não está em nenhuma campanha
          </label>
          {selected.size > 0 && (
            <div className="ml-auto flex items-center gap-2">
              <span className="text-sm text-muted">{selected.size} selecionados</span>
              <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
                Adicionar à campanha
              </Button>
              <Button variant="danger" size="sm" onClick={removeSelected}>
                Excluir
              </Button>
            </div>
          )}
        </div>

        {contacts.loading ? (
          <Loading />
        ) : !contacts.data?.length ? (
          <EmptyState
            title="Nenhum contato ainda"
            action={
              <Button variant="primary" onClick={() => setImportOpen(true)}>
                Importar planilha
              </Button>
            }
          >
            Importe a planilha com nome, WhatsApp, empresa e o que mais tiver (data do jantar, ocasião, observações). Há um
            exemplo em <code>exemplos/contatos-exemplo.csv</code>.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line bg-canvas text-xs text-muted">
                <tr>
                  <th className="w-10 px-4 py-2.5">
                    <input type="checkbox" aria-label="Selecionar todos" checked={allSelected} onChange={toggleAll} />
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Nome</th>
                  <th className="px-3 py-2.5 font-semibold">Empresa</th>
                  <th className="px-3 py-2.5 font-semibold">WhatsApp</th>
                  <th className="px-3 py-2.5 font-semibold">Campanhas</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-b border-line last:border-0 hover:bg-canvas/60">
                    <td className="px-4 py-2.5">
                      <input type="checkbox" aria-label={`Selecionar ${c.name}`} checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{c.name || "Sem nome"}</div>
                      {c.email && <div className="text-xs text-muted">{c.email}</div>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div>{c.company || "—"}</div>
                      {c.jobTitle && <div className="text-xs text-muted">{c.jobTitle}</div>}
                    </td>
                    <td className="tabular px-3 py-2.5">
                      {normalizePhone(c.phone) ? formatPhone(c.phone) : <Badge tone="warn">{c.phone ? "Inválido" : "Sem número"}</Badge>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {c.campaigns.length ? (
                          c.campaigns.map((k) => (
                            <Link key={k.id} href={`/campanhas/${k.id}`}>
                              <Badge tone="brand">{k.name}</Badge>
                            </Link>
                          ))
                        ) : (
                          <span className="text-xs text-muted">Nenhuma</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setEditing({ contact: c })}>
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted">
                      Nenhum contato encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {!!contacts.data?.length && (
          <p className="text-xs text-muted">
            {rows.length} de {contacts.data.length} contatos
          </p>
        )}
      </div>

      <ImportCsvModal open={importOpen} onClose={() => setImportOpen(false)} onDone={refresh} campaigns={campaigns.data ?? []} />

      {editing && (
        <ContactModal
          key={editing.contact?.id ?? "new"}
          contact={editing.contact}
          open
          onClose={() => setEditing(null)}
          onSaved={() => {
            toast("Contato salvo");
            refresh();
          }}
        />
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Adicionar à campanha"
        footer={
          <>
            <Button onClick={() => setAddOpen(false)}>Cancelar</Button>
            <Button variant="primary" onClick={addToCampaign} disabled={!targetCampaign}>
              Adicionar {selected.size} contatos
            </Button>
          </>
        }
      >
        {campaigns.data?.length ? (
          <Field label="Campanha" htmlFor="add-campaign">
            <Select id="add-campaign" value={targetCampaign} onChange={(e) => setTargetCampaign(e.target.value)}>
              <option value="">Escolha…</option>
              {campaigns.data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.stats.total} contatos)
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <p className="text-sm text-muted">
            Você ainda não tem campanhas. <Link href="/campanhas" className="text-brand underline">Crie uma em Campanhas</Link>.
          </p>
        )}
      </Modal>
      {dialog}
    </>
  );
}
