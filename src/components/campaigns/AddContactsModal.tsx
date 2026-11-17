"use client";

import { useMemo, useState } from "react";
import type { Contact } from "@/lib/types";
import { api } from "@/lib/client";
import { normKey } from "@/lib/csv";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { useResource } from "@/lib/useResource";
import { Badge, Button, ErrorBox, Input, Loading, Modal } from "@/components/ui";

/** Escolhe contatos da base para colocar na campanha. Monte só quando aberto. */
export function AddContactsModal({
  campaignId,
  existingContactIds,
  onClose,
  onAdded,
}: {
  campaignId: string;
  existingContactIds: Set<string>;
  onClose: () => void;
  onAdded: (n: number) => void;
}) {
  const { data, loading, error } = useResource<Contact[]>("/api/contacts");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const available = useMemo(() => {
    const q = normKey(query);
    return (data ?? [])
      .filter((c) => !existingContactIds.has(c.id))
      .filter((c) => !q || normKey([c.name, c.company, c.email, c.jobTitle].join(" ")).includes(q));
  }, [data, query, existingContactIds]);

  const allSelected = available.length > 0 && available.every((c) => selected.has(c.id));

  const add = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const r = await api<{ added: number }>(`/api/campaigns/${campaignId}/contacts`, {
        method: "POST",
        body: { contactIds: [...selected] },
      });
      onAdded(r.added);
      onClose();
    } catch (e) {
      setSaveError((e as Error).message);
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Adicionar contatos à campanha"
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={add} disabled={!selected.size || saving}>
            {saving ? "Adicionando…" : `Adicionar ${selected.size || ""} contatos`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {(error || saveError) && <ErrorBox>{error || saveError}</ErrorBox>}
        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="search"
            aria-label="Buscar contatos"
            placeholder="Buscar por nome ou empresa…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="max-w-xs"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() =>
                setSelected((s) => {
                  const n = new Set(s);
                  if (allSelected) available.forEach((c) => n.delete(c.id));
                  else available.forEach((c) => n.add(c.id));
                  return n;
                })
              }
            />
            Selecionar todos ({available.length})
          </label>
        </div>
        {loading ? (
          <Loading />
        ) : !available.length ? (
          <p className="py-6 text-center text-sm text-muted">
            {data?.length ? "Todos os contatos já estão nesta campanha." : "Nenhum contato na base. Importe um CSV primeiro."}
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {available.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-canvas">
                  <input
                    type="checkbox"
                    checked={selected.has(c.id)}
                    onChange={() =>
                      setSelected((s) => {
                        const n = new Set(s);
                        if (n.has(c.id)) n.delete(c.id);
                        else n.add(c.id);
                        return n;
                      })
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{c.name || "Sem nome"}</span>
                    <span className="block text-xs text-muted">{[c.company, c.jobTitle].filter(Boolean).join(" · ")}</span>
                  </span>
                  {normalizePhone(c.phone) ? (
                    <span className="tabular text-xs text-muted">{formatPhone(c.phone)}</span>
                  ) : (
                    <Badge tone="warn">Sem WhatsApp</Badge>
                  )}
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
