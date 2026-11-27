"use client";

import { useState } from "react";
import type { Campaign, CampaignMessage, Contact, MessageStatus, Profile } from "@/lib/types";
import { MESSAGE_STATUS } from "@/lib/types";
import { formatPhone, hasMultiplePhones, normalizePhone, whatsappLink } from "@/lib/phone";
import { shareableExtras } from "@/lib/privacy";
import { Badge, Button, Select, Textarea, cx } from "@/components/ui";

export type MessageRow = CampaignMessage & { contact: Contact };

const STRIPE: Record<MessageStatus, string> = {
  pendente: "border-l-line",
  enviado: "border-l-brand",
  respondeu: "border-l-wa",
  reuniao: "border-l-violet",
  sem_interesse: "border-l-warn",
};

function prettyKey(k: string) {
  const s = k.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function prettyValue(v: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?$/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` ${m[4]}` : ""}` : v;
}

export function MessageCard({
  msg,
  campaign,
  profiles,
  busy,
  aiReady,
  onPatch,
  onRegenerate,
  onRemove,
  onCopy,
}: {
  msg: MessageRow;
  campaign: Campaign;
  profiles: Profile[];
  busy: boolean;
  aiReady: boolean;
  onPatch: (patch: Partial<Pick<CampaignMessage, "body" | "status" | "profileId">>) => void;
  onRegenerate: () => void;
  onRemove: () => void;
  onCopy: (text: string) => void;
}) {
  const [text, setText] = useState(msg.body);
  const [synced, setSynced] = useState(msg.body);
  // Quando a mensagem muda no servidor (ex.: gerada pela IA), atualiza o campo
  if (msg.body !== synced) {
    setSynced(msg.body);
    setText(msg.body);
  }

  const c = msg.contact;
  const phoneOk = !!normalizePhone(c.phone);
  const link = whatsappLink(c.phone, text);
  const effectiveProfileId = msg.profileId ?? campaign.defaultProfileId;
  const effectiveProfile = profiles.find((p) => p.id === effectiveProfileId);
  const defaultProfile = profiles.find((p) => p.id === campaign.defaultProfileId);
  const writtenAs = profiles.find((p) => p.id === msg.generatedWithProfileId);
  const profileMismatch =
    !!text && !!msg.generatedWithProfileId && !!effectiveProfileId && msg.generatedWithProfileId !== effectiveProfileId;

  const context = [
    c.notes && ["Observações", c.notes],
    ...shareableExtras(c.extra)
      .slice(0, 6)
      .map(([k, v]) => [prettyKey(k), prettyValue(v)]),
  ].filter(Boolean) as [string, string][];

  const saveText = () => {
    if (text !== msg.body) onPatch({ body: text });
  };

  return (
    <article className={cx("flex flex-col gap-3 rounded-xl border border-l-4 border-line bg-surface p-4", STRIPE[msg.status])}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{c.name || "Sem nome"}</h3>
          <p className="text-sm text-muted">{[c.company, c.jobTitle].filter(Boolean).join(" · ") || "—"}</p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            aria-label={`Status de ${c.name}`}
            value={msg.status}
            onChange={(e) => onPatch({ status: e.target.value as MessageStatus })}
            className="w-auto py-1.5 text-[13px]"
          >
            {MESSAGE_STATUS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="ghost" aria-label={`Remover ${c.name} da campanha`} title="Remover da campanha" onClick={onRemove}>
            ✕
          </Button>
        </div>
      </div>

      {context.length > 0 && (
        <p className="text-[13px] text-muted">
          {context.map(([k, v], i) => (
            <span key={k}>
              {i > 0 && " · "}
              <b className="font-semibold text-ink">{k}:</b> {v}
            </span>
          ))}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor={`pf-${msg.id}`} className="font-medium text-muted">
          Enviar como
        </label>
        <Select
          id={`pf-${msg.id}`}
          value={msg.profileId ?? ""}
          onChange={(e) => onPatch({ profileId: e.target.value || null })}
          className="w-auto py-1.5 text-[13px]"
        >
          <option value="">{defaultProfile ? `${defaultProfile.name} (padrão da campanha)` : "Escolha um perfil"}</option>
          {profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.role ? ` · ${p.role}` : ""}
            </option>
          ))}
        </Select>
        {!effectiveProfile && <Badge tone="warn">Sem perfil</Badge>}
      </div>

      {profileMismatch && (
        <p className="rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">
          Esta mensagem foi escrita como {writtenAs?.name ?? "outro perfil"}. Refaça com IA para usar a voz de{" "}
          {effectiveProfile?.name}.
        </p>
      )}

      <Textarea
        aria-label={`Mensagem para ${c.name}`}
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={saveText}
        disabled={busy}
        placeholder="Sem mensagem ainda. Gere com IA ou escreva aqui."
        className={cx("min-h-[96px]", busy && "opacity-50")}
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className={cx("tabular text-[13px]", !phoneOk && "font-medium text-warn")}>
          {phoneOk ? formatPhone(c.phone) : "Sem WhatsApp válido"}
        </span>
        {phoneOk && hasMultiplePhones(c.phone) && (
          <span className="text-xs text-muted" title={c.phone}>
            (1º celular de {c.phone})
          </span>
        )}
        <span className={cx("tabular text-xs", text.length > campaign.maxChars ? "text-warn" : "text-muted")}>
          {text.length}/{campaign.maxChars} caracteres
        </span>
        {msg.aiGenerated && text === msg.body && <Badge tone="violet">IA</Badge>}
        <div className="ml-auto flex flex-wrap gap-1.5">
          <Button size="sm" onClick={onRegenerate} disabled={busy || !aiReady || !effectiveProfile} title={!effectiveProfile ? "Escolha um perfil" : undefined}>
            {busy ? "Escrevendo…" : text ? "Refazer com IA" : "Gerar com IA"}
          </Button>
          <Button size="sm" onClick={() => onCopy(text)} disabled={!text}>
            Copiar
          </Button>
          {link && text ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                const patch: Partial<Pick<CampaignMessage, "body" | "status">> = {};
                if (text !== msg.body) patch.body = text;
                if (msg.status === "pendente") patch.status = "enviado";
                if (Object.keys(patch).length) onPatch(patch);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-wa bg-wa px-2.5 py-1 text-[13px] font-semibold text-white hover:brightness-110"
            >
              Abrir no WhatsApp
            </a>
          ) : (
            <span
              aria-disabled="true"
              title={phoneOk ? "Escreva ou gere a mensagem primeiro" : "Contato sem WhatsApp válido"}
              className="inline-flex cursor-not-allowed items-center rounded-lg border border-line bg-canvas px-2.5 py-1 text-[13px] font-semibold text-muted"
            >
              Abrir no WhatsApp
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
