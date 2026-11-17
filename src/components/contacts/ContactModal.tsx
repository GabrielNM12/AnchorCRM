"use client";

import { useState } from "react";
import type { Contact } from "@/lib/types";
import { api } from "@/lib/client";
import { Button, ErrorBox, Field, Input, Modal, Textarea } from "@/components/ui";

type Draft = Pick<Contact, "name" | "phone" | "email" | "company" | "jobTitle" | "notes"> & {
  extra: { key: string; value: string }[];
};

function toDraft(c?: Contact | null): Draft {
  return {
    name: c?.name ?? "",
    phone: c?.phone ?? "",
    email: c?.email ?? "",
    company: c?.company ?? "",
    jobTitle: c?.jobTitle ?? "",
    notes: c?.notes ?? "",
    extra: Object.entries(c?.extra ?? {}).map(([key, value]) => ({ key, value })),
  };
}

/** Formulário de contato. Monte com key={contato.id} para reiniciar ao trocar de contato. */
export function ContactModal({
  contact,
  open,
  onClose,
  onSaved,
}: {
  contact: Contact | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(contact));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const save = async () => {
    setSaving(true);
    setError(null);
    const body = {
      ...draft,
      extra: Object.fromEntries(draft.extra.filter((e) => e.key.trim()).map((e) => [e.key.trim(), e.value])),
    };
    try {
      if (contact) await api(`/api/contacts/${contact.id}`, { method: "PATCH", body });
      else await api("/api/contacts", { method: "POST", body });
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={contact ? "Editar contato" : "Novo contato"}
      wide
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            {saving ? "Salvando…" : "Salvar contato"}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {error && <div className="md:col-span-2"><ErrorBox>{error}</ErrorBox></div>}
        <Field label="Nome" htmlFor="ct-name">
          <Input id="ct-name" value={draft.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="WhatsApp" htmlFor="ct-phone" hint="Com DDD. O 55 do Brasil é adicionado automaticamente.">
          <Input id="ct-phone" value={draft.phone} onChange={(e) => set("phone", e.target.value)} placeholder="(11) 99999-9999" />
        </Field>
        <Field label="E-mail" htmlFor="ct-email">
          <Input id="ct-email" type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <Field label="Empresa" htmlFor="ct-company">
          <Input id="ct-company" value={draft.company} onChange={(e) => set("company", e.target.value)} />
        </Field>
        <Field label="Cargo" htmlFor="ct-job">
          <Input id="ct-job" value={draft.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} />
        </Field>
        <Field label="Observações" htmlFor="ct-notes" className="md:col-span-2" hint="Detalhes que deixam a mensagem pessoal: o que gostou, quem decide, como foi o evento.">
          <Textarea id="ct-notes" rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>

        <div className="flex flex-col gap-2 md:col-span-2">
          <p className="text-[13px] font-semibold text-muted">Informações extras</p>
          {draft.extra.map((row, i) => (
            <div key={i} className="grid grid-cols-[1fr_2fr_auto] gap-2">
              <Input
                aria-label="Campo"
                value={row.key}
                placeholder="data_jantar"
                onChange={(e) => set("extra", draft.extra.map((r, j) => (j === i ? { ...r, key: e.target.value } : r)))}
              />
              <Input
                aria-label="Valor"
                value={row.value}
                onChange={(e) => set("extra", draft.extra.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))}
              />
              <Button variant="ghost" aria-label="Remover campo" onClick={() => set("extra", draft.extra.filter((_, j) => j !== i))}>
                ✕
              </Button>
            </div>
          ))}
          <div>
            <Button size="sm" onClick={() => set("extra", [...draft.extra, { key: "", value: "" }])}>
              Adicionar campo
            </Button>
          </div>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
