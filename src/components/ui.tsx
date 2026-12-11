"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/* ---------------- Botões ---------------- */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "wa";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-white border-brand hover:brightness-110",
  secondary: "bg-surface text-ink border-line hover:border-muted",
  ghost: "bg-transparent text-ink border-transparent hover:bg-canvas",
  danger: "bg-surface text-danger border-line hover:border-danger hover:bg-danger-soft",
  wa: "bg-wa text-white border-wa hover:brightness-110",
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-2.5 py-1 text-[13px]" : "px-3.5 py-2 text-sm",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

/* ---------------- Campos ---------------- */

// Largura total por padrão; um className com w-* substitui.
const width = (className?: string) => (/(^|\s)w-/.test(className ?? "") ? "" : "w-full");
const fieldBase =
  "rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none";

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(fieldBase, width(className), className)} />;
}

export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(fieldBase, width(className), "resize-y leading-relaxed", className)} />;
}

export function Select({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={cx(fieldBase, width(className), "pr-8", className)} />;
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col gap-1", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-muted">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

/* ---------------- Estrutura ---------------- */

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line bg-surface px-6 py-5 lg:px-8">
      <div className="min-w-0">
        {back}
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-[70ch] text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-xl border border-line bg-surface", className)}>{children}</div>;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="max-w-[52ch] text-sm text-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "brand" | "wa" | "warn" | "danger" | "violet";
  children: ReactNode;
}) {
  const tones = {
    neutral: "bg-canvas text-muted",
    brand: "bg-brand-soft text-brand",
    wa: "bg-wa-soft text-wa",
    warn: "bg-warn-soft text-warn",
    danger: "bg-danger-soft text-danger",
    violet: "bg-violet-soft text-violet",
  };
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", tones[tone])}>
      {children}
    </span>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-w-[120px] flex-col rounded-xl border border-line bg-surface px-4 py-3">
      <span className="tabular text-2xl font-semibold">{value}</span>
      <span className="text-xs text-muted">
        {label}
        {sub ? <> · {sub}</> : null}
      </span>
    </div>
  );
}

export function Loading({ label = "Carregando…" }: { label?: string }) {
  return <p className="px-6 py-10 text-sm text-muted lg:px-8">{label}</p>;
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return <div className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{children}</div>;
}

/* ---------------- Modal ---------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // O Next.js esconde (sem desmontar) a tela anterior ao navegar. Um modal que
  // ficasse aberto nela continuaria bloqueando a página nova inteira, que parece
  // travada. Por isso, quando a tela sai de cena, o modal é fechado.
  useLayoutEffect(() => {
    const d = ref.current;
    return () => {
      if (d?.open) {
        d.close();
        onCloseRef.current();
      }
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // Sem fechar ao clicar fora: evita perder o formulário por um clique
      // acidental (ou ao soltar o mouse fora depois de selecionar um texto).
      // Fecha só pelo ✕, por Cancelar/Salvar ou pela tecla Esc.
      className={cx(
        "m-auto w-[calc(100%-2rem)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-navy/40",
        wide ? "max-w-4xl" : "max-w-xl",
      )}
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-md px-2 py-1 text-muted hover:bg-canvas"
            >
              ✕
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/* ---------------- Confirmação ---------------- */

export function useConfirm() {
  const [state, setState] = useState<{ text: string; resolve: (ok: boolean) => void } | null>(null);
  const confirm = useCallback(
    (text: string) => new Promise<boolean>((resolve) => setState({ text, resolve })),
    [],
  );
  const close = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };
  const dialog = (
    <Modal
      open={!!state}
      onClose={() => close(false)}
      title="Confirmar"
      footer={
        <>
          <Button onClick={() => close(false)}>Cancelar</Button>
          <Button variant="danger" onClick={() => close(true)}>
            Confirmar
          </Button>
        </>
      }
    >
      <p className="text-sm">{state?.text}</p>
    </Modal>
  );
  return { confirm, dialog };
}

/* ---------------- Toasts ---------------- */

type Toast = { id: number; text: string; tone: "ok" | "error" };
const ToastCtx = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tone === "error" ? 6000 : 2600);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2" role="status" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            className={cx(
              "max-w-md rounded-lg px-4 py-2 text-sm shadow-lg",
              t.tone === "error" ? "bg-danger text-white" : "bg-navy text-white",
            )}
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
