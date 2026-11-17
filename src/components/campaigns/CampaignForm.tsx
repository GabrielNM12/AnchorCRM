"use client";

import Link from "next/link";
import type { Campaign, Profile } from "@/lib/types";
import { TONES } from "@/lib/types";
import { Field, Input, Select, Textarea } from "@/components/ui";

export type CampaignDraft = Pick<Campaign, "name" | "goal" | "tone" | "maxChars" | "instructions"> & {
  defaultProfileId: string;
};

export const EMPTY_CAMPAIGN: CampaignDraft = {
  name: "",
  goal: "",
  tone: TONES[0],
  maxChars: 450,
  instructions: "",
  defaultProfileId: "",
};

export function campaignToDraft(c: Campaign): CampaignDraft {
  return {
    name: c.name,
    goal: c.goal,
    tone: c.tone,
    maxChars: c.maxChars,
    instructions: c.instructions,
    defaultProfileId: c.defaultProfileId ?? "",
  };
}

const SIZES = [
  { v: 300, l: "Curta (até 300 caracteres)" },
  { v: 450, l: "Média (até 450)" },
  { v: 650, l: "Longa (até 650)" },
  { v: 900, l: "Bem longa (até 900)" },
];

export function CampaignForm({
  draft,
  onChange,
  profiles,
  onSubmit,
}: {
  draft: CampaignDraft;
  onChange: (d: CampaignDraft) => void;
  profiles: Profile[];
  onSubmit: () => void;
}) {
  const set = <K extends keyof CampaignDraft>(k: K, v: CampaignDraft[K]) => onChange({ ...draft, [k]: v });
  const sizes = SIZES.some((s) => s.v === draft.maxChars) ? SIZES : [...SIZES, { v: draft.maxChars, l: `Até ${draft.maxChars}` }];
  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Field label="Nome da campanha" htmlFor="cp-name" className="md:col-span-2">
        <Input id="cp-name" value={draft.name} onChange={(e) => set("name", e.target.value)} placeholder="Reativação jantares 2025–2026" required />
      </Field>
      <Field
        label="Objetivo da mensagem"
        htmlFor="cp-goal"
        className="md:col-span-2"
        hint="O que a pessoa deve saber e qual o próximo passo que você quer."
      >
        <Textarea
          id="cp-goal"
          rows={3}
          value={draft.goal}
          onChange={(e) => set("goal", e.target.value)}
          placeholder="Contar da nova parceria em primeira mão e propor uma conversa rápida para planejar os eventos de 2027 (kick-off, convenções, jantares com clientes)."
        />
      </Field>
      <Field
        label="Perfil padrão"
        htmlFor="cp-profile"
        hint={
          profiles.length ? (
            "Usado quando a mensagem não tiver um perfil próprio. Dá para trocar em cada contato."
          ) : (
            <>
              Nenhum perfil ainda. <Link href="/perfis" className="text-brand underline">Crie em Perfis</Link>.
            </>
          )
        }
      >
        <Select id="cp-profile" value={draft.defaultProfileId} onChange={(e) => set("defaultProfileId", e.target.value)}>
          <option value="">Nenhum</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.role ? ` · ${p.role}` : ""}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Tom" htmlFor="cp-tone">
        <Select id="cp-tone" value={draft.tone} onChange={(e) => set("tone", e.target.value)}>
          {(TONES.includes(draft.tone) ? TONES : [...TONES, draft.tone]).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      </Field>
      <Field label="Tamanho" htmlFor="cp-size">
        <Select id="cp-size" value={draft.maxChars} onChange={(e) => set("maxChars", Number(e.target.value))}>
          {sizes.map((s) => (
            <option key={s.v} value={s.v}>
              {s.l}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Instruções extras (opcional)" htmlFor="cp-instr" className="md:col-span-2">
        <Textarea
          id="cp-instr"
          rows={2}
          value={draft.instructions}
          onChange={(e) => set("instructions", e.target.value)}
          placeholder="Ex.: não falar de preço; mencionar que ainda temos datas em dezembro."
        />
      </Field>
      <button type="submit" hidden />
    </form>
  );
}
