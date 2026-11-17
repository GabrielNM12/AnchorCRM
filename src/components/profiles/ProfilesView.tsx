"use client";

import { useState } from "react";
import type { Profile } from "@/lib/types";
import { api } from "@/lib/client";
import { formatPhone } from "@/lib/phone";
import { useResource } from "@/lib/useResource";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Field,
  Input,
  Loading,
  Modal,
  PageHeader,
  Textarea,
  useConfirm,
  useToast,
} from "@/components/ui";

type Draft = Omit<Profile, "id" | "createdAt" | "updatedAt">;
const EMPTY: Draft = {
  name: "",
  role: "",
  company: "",
  phone: "",
  context: "",
  style: "",
  sampleMessage: "",
  signature: "",
};

export function ProfilesView() {
  const { data, error, loading, reload } = useResource<Profile[]>("/api/profiles");
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const toast = useToast();
  const { confirm, dialog } = useConfirm();

  const open = (p?: Profile) => {
    setFormError(null);
    setEditing(
      p
        ? {
            id: p.id,
            draft: {
              name: p.name,
              role: p.role,
              company: p.company,
              phone: p.phone,
              context: p.context,
              style: p.style,
              sampleMessage: p.sampleMessage,
              signature: p.signature,
            },
          }
        : { id: null, draft: { ...EMPTY } },
    );
  };

  const set = (k: keyof Draft, v: string) =>
    setEditing((e) => (e ? { ...e, draft: { ...e.draft, [k]: v } } : e));

  const save = async () => {
    if (!editing) return;
    setSaving(true);
    setFormError(null);
    try {
      if (editing.id) await api(`/api/profiles/${editing.id}`, { method: "PATCH", body: editing.draft });
      else await api("/api/profiles", { method: "POST", body: editing.draft });
      toast(editing.id ? "Perfil atualizado" : "Perfil criado");
      setEditing(null);
      reload();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p: Profile) => {
    if (!(await confirm(`Excluir o perfil "${p.name}"? Mensagens que usam este perfil ficarão sem perfil.`))) return;
    try {
      await api(`/api/profiles/${p.id}`, { method: "DELETE" });
      toast("Perfil excluído");
      reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <>
      <PageHeader
        title="Perfis"
        description="Quem envia as mensagens. A IA escreve na voz do perfil escolhido, usando o contexto e o jeito de escrever que você descrever aqui."
        actions={
          <Button variant="primary" onClick={() => open()}>
            Novo perfil
          </Button>
        }
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-8">
        {error && <ErrorBox>{error}</ErrorBox>}
        {loading ? (
          <Loading />
        ) : !data?.length ? (
          <EmptyState
            title="Nenhum perfil ainda"
            action={
              <Button variant="primary" onClick={() => open()}>
                Criar o primeiro perfil
              </Button>
            }
          >
            Crie um perfil para cada pessoa que vai enviar mensagens, por exemplo o chef associado. Quanto mais
            contexto, mais pessoal fica a mensagem.
          </EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.map((p) => (
              <Card key={p.id} className="flex flex-col gap-3 p-5">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand">
                    {p.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold">{p.name}</h3>
                    <p className="text-sm text-muted">{[p.role, p.company].filter(Boolean).join(" · ") || "Sem descrição"}</p>
                  </div>
                </div>
                {p.context && <p className="line-clamp-3 text-sm">{p.context}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {p.phone && <Badge tone="wa">{formatPhone(p.phone)}</Badge>}
                  {p.style && <Badge tone="violet">Estilo definido</Badge>}
                  {p.sampleMessage && <Badge tone="brand">Com exemplo</Badge>}
                </div>
                <div className="mt-auto flex gap-2 pt-1">
                  <Button size="sm" onClick={() => open(p)}>
                    Editar
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => remove(p)}>
                    Excluir
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? "Editar perfil" : "Novo perfil"}
        wide
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Cancelar</Button>
            <Button variant="primary" onClick={save} disabled={saving}>
              {saving ? "Salvando…" : "Salvar perfil"}
            </Button>
          </>
        }
      >
        {editing && (
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {formError && <div className="md:col-span-2"><ErrorBox>{formError}</ErrorBox></div>}
            <Field label="Nome" htmlFor="pf-name">
              <Input id="pf-name" value={editing.draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Rafael" required />
            </Field>
            <Field label="WhatsApp de quem envia" htmlFor="pf-phone" hint="Só para referência: o envio sai do WhatsApp aberto no aparelho.">
              <Input id="pf-phone" value={editing.draft.phone} onChange={(e) => set("phone", e.target.value)} placeholder="(11) 99999-9999" />
            </Field>
            <Field label="Quem é para os contatos" htmlFor="pf-role">
              <Input id="pf-role" value={editing.draft.role} onChange={(e) => set("role", e.target.value)} placeholder="Chef que preparou os jantares" />
            </Field>
            <Field label="Empresa ou parceria que representa" htmlFor="pf-company">
              <Input id="pf-company" value={editing.draft.company} onChange={(e) => set("company", e.target.value)} placeholder="Associado da Ágape Eventos" />
            </Field>
            <Field
              label="Contexto e história com os contatos"
              htmlFor="pf-context"
              className="md:col-span-2"
              hint="O que a IA precisa saber: há quanto tempo atende, que tipo de evento fazia, o que mudou agora."
            >
              <Textarea
                id="pf-context"
                rows={4}
                value={editing.draft.context}
                onChange={(e) => set("context", e.target.value)}
                placeholder="Há 8 anos faço jantares corporativos sob medida em São Paulo. Agora sou associado da Ágape Eventos, então consigo cuidar do evento completo: local, bebidas, equipe e cardápio."
              />
            </Field>
            <Field label="Jeito de escrever" htmlFor="pf-style" className="md:col-span-2">
              <Textarea
                id="pf-style"
                rows={2}
                value={editing.draft.style}
                onChange={(e) => set("style", e.target.value)}
                placeholder="Informal e simpático, frases curtas, chama de 'você', usa no máximo um emoji."
              />
            </Field>
            <Field
              label="Exemplo de mensagem real (opcional)"
              htmlFor="pf-sample"
              className="md:col-span-2"
              hint="Cole uma mensagem que essa pessoa escreveu de verdade. A IA imita o estilo, não o conteúdo."
            >
              <Textarea id="pf-sample" rows={3} value={editing.draft.sampleMessage} onChange={(e) => set("sampleMessage", e.target.value)} />
            </Field>
            <Field label="Assinatura (opcional)" htmlFor="pf-sign">
              <Input id="pf-sign" value={editing.draft.signature} onChange={(e) => set("signature", e.target.value)} placeholder="Rafael · Ágape Eventos" />
            </Field>
            <button type="submit" hidden />
          </form>
        )}
      </Modal>
      {dialog}
    </>
  );
}
