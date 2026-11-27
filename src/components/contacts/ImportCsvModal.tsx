"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/client";
import {
  FIELD_LABELS,
  guessMapping,
  parseCsv,
  readSpreadsheet,
  type MappedField,
  type ParsedCsv,
  type SheetFile,
} from "@/lib/csv";
import { normalizePhone } from "@/lib/phone";
import type { CampaignSummary } from "@/lib/types";
import { Badge, Button, ErrorBox, Field, Modal, Select, Textarea, cx } from "@/components/ui";

interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  invalid: number;
  addedToCampaign: number;
}

export function ImportCsvModal({
  open,
  onClose,
  onDone,
  campaigns,
  defaultCampaignId = "",
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  campaigns: CampaignSummary[];
  defaultCampaignId?: string;
}) {
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [sheets, setSheets] = useState<SheetFile["sheets"]>([]);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [fileName, setFileName] = useState("");
  const [paste, setPaste] = useState("");
  const [mapping, setMapping] = useState<Record<MappedField, string>>(guessMapping([]));
  const [keepExtra, setKeepExtra] = useState(true);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [campaignId, setCampaignId] = useState(defaultCampaignId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [over, setOver] = useState(false);

  const reset = () => {
    setCsv(null);
    setSheets([]);
    setSheetIdx(0);
    setFileName("");
    setPaste("");
    setError(null);
    setResult(null);
    setCampaignId(defaultCampaignId);
  };
  const close = () => {
    reset();
    onClose();
  };

  const applySheet = (parsed: ParsedCsv) => {
    if (!parsed.columns.length || !parsed.rows.length) {
      setError("Não encontrei linhas. Confira se a primeira linha tem os títulos das colunas.");
      setCsv(null);
      return;
    }
    setError(null);
    setCsv(parsed);
    setMapping(guessMapping(parsed.columns));
  };

  const loadFile = (file: SheetFile, name: string) => {
    setFileName(name);
    setSheets(file.sheets);
    const first = Math.max(0, file.sheets.findIndex((s) => s.data.rows.length));
    setSheetIdx(first);
    if (file.sheets[first]) applySheet(file.sheets[first].data);
    else setError("A planilha está vazia.");
  };

  const onFile = async (file?: File | null) => {
    if (!file) return;
    try {
      loadFile(await readSpreadsheet(file), file.name);
    } catch (e) {
      setError((e as Error).message || "Não consegui ler o arquivo.");
    }
  };

  const mapped = useMemo(() => {
    if (!csv) return [];
    const mappedCols = new Set(Object.values(mapping).filter(Boolean));
    return csv.rows.map((r) => {
      const c: Record<string, unknown> = {};
      (Object.keys(mapping) as MappedField[]).forEach((f) => {
        c[f] = mapping[f] ? r[mapping[f]] ?? "" : "";
      });
      c.extra = keepExtra
        ? Object.fromEntries(csv.columns.filter((col) => !mappedCols.has(col) && r[col]).map((col) => [col, r[col]]))
        : {};
      return c;
    });
  }, [csv, mapping, keepExtra]);

  const validPhones = mapped.filter((m) => normalizePhone(String(m.phone ?? ""))).length;
  const extraCols = csv ? csv.columns.filter((c) => !Object.values(mapping).includes(c)) : [];

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<ImportResult>("/api/contacts/import", {
        method: "POST",
        body: { contacts: mapped, campaignId: campaignId || undefined, updateExisting },
      });
      setResult(r);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Importar contatos (CSV ou Excel)"
      wide
      footer={
        result ? (
          <Button variant="primary" onClick={close}>
            Concluir
          </Button>
        ) : csv ? (
          <>
            <Button onClick={reset}>Trocar arquivo</Button>
            <Button variant="primary" onClick={submit} disabled={busy || (!mapping.name && !mapping.phone && !mapping.email)}>
              {busy ? "Importando…" : `Importar ${mapped.length} contatos`}
            </Button>
          </>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorBox>{error}</ErrorBox>}

        {result ? (
          <div className="flex flex-col gap-2 text-sm">
            <p className="text-base font-semibold">Importação concluída</p>
            <ul className="list-inside list-disc text-muted">
              <li>{result.created} contatos novos</li>
              <li>{result.updated} contatos existentes atualizados</li>
              {result.skipped > 0 && <li>{result.skipped} duplicados ignorados</li>}
              {result.invalid > 0 && <li>{result.invalid} linhas sem nome, telefone ou e-mail ignoradas</li>}
              {campaignId && <li>{result.addedToCampaign} adicionados à campanha</li>}
            </ul>
          </div>
        ) : !csv ? (
          <>
            <label
              htmlFor="csv-file"
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                onFile(e.dataTransfer.files[0]);
              }}
              className={cx(
                "flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-6 py-10 text-center",
                over ? "border-brand bg-brand-soft" : "border-line bg-canvas",
              )}
            >
              <span className="font-semibold">Arraste a planilha aqui</span>
              <span className="text-sm text-muted">ou clique para escolher. Aceita Excel (.xlsx) e CSV com vírgula, ponto e vírgula ou tab.</span>
              <input
                id="csv-file"
                type="file"
                accept=".csv,.tsv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                onChange={(e) => {
                  onFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <Field label="Ou cole as células do Excel / Google Sheets (com a linha de títulos)" htmlFor="csv-paste">
              <Textarea id="csv-paste" rows={4} value={paste} onChange={(e) => setPaste(e.target.value)} />
            </Field>
            <div>
              <Button onClick={() => paste.trim() && loadFile({ sheets: [{ name: "Texto colado", data: parseCsv(paste) }] }, "Texto colado")} disabled={!paste.trim()}>
                Usar texto colado
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{fileName}</span>
              <Badge>{csv.rows.length} linhas</Badge>
              {sheets.length > 1 && (
                <label className="ml-auto flex items-center gap-2">
                  <span className="text-muted">Aba</span>
                  <Select
                    aria-label="Aba da planilha"
                    value={sheetIdx}
                    onChange={(e) => {
                      const i = Number(e.target.value);
                      setSheetIdx(i);
                      applySheet(sheets[i].data);
                    }}
                    className="w-auto py-1 text-[13px]"
                  >
                    {sheets.map((s, i) => (
                      <option key={s.name} value={i}>
                        {s.name} ({s.data.rows.length})
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              <Badge tone={validPhones ? "wa" : "warn"}>{validPhones} com WhatsApp válido</Badge>
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold">Quais colunas são o quê?</p>
              <div className="grid gap-3 sm:grid-cols-3">
                {(Object.keys(FIELD_LABELS) as MappedField[]).map((f) => (
                  <Field key={f} label={FIELD_LABELS[f]} htmlFor={`map-${f}`}>
                    <Select id={`map-${f}`} value={mapping[f]} onChange={(e) => setMapping((m) => ({ ...m, [f]: e.target.value }))}>
                      <option value="">(nenhuma)</option>
                      {csv.columns.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ))}
              </div>
            </div>

            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={keepExtra} onChange={(e) => setKeepExtra(e.target.checked)} />
              <span>
                Guardar as outras colunas como informações extras
                {extraCols.length > 0 && <span className="text-muted"> ({extraCols.join(", ")})</span>}. Elas viram contexto para a IA.
              </span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={updateExisting} onChange={(e) => setUpdateExisting(e.target.checked)} />
              Atualizar contatos que já existem (mesmo telefone ou e-mail)
            </label>

            <Field label="Adicionar a uma campanha (opcional)" htmlFor="imp-campaign">
              <Select id="imp-campaign" value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
                <option value="">Só importar para a base</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>

            <div>
              <p className="mb-2 text-sm font-semibold">Prévia</p>
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-left text-sm">
                  <thead className="bg-canvas text-xs text-muted">
                    <tr>
                      <th className="px-3 py-2">Nome</th>
                      <th className="px-3 py-2">WhatsApp</th>
                      <th className="px-3 py-2">Empresa</th>
                      <th className="px-3 py-2">Extras</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mapped.slice(0, 5).map((m, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className="px-3 py-2">{String(m.name || "—")}</td>
                        <td className="px-3 py-2">
                          {normalizePhone(String(m.phone ?? "")) ? (
                            String(m.phone)
                          ) : (
                            <Badge tone="warn">{m.phone ? "inválido" : "vazio"}</Badge>
                          )}
                        </td>
                        <td className="px-3 py-2">{String(m.company || "—")}</td>
                        <td className="px-3 py-2 text-muted">{Object.keys(m.extra as object).length} campos</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
