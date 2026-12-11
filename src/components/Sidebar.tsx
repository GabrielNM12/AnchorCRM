"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { sendPasswordResetEmail } from "./auth/password";
import { authErrorMessage } from "./auth/messages";
import { cx, useToast } from "./ui";

const NAV = [
  {
    href: "/campanhas",
    label: "Campanhas",
    desc: "Grupos de contatos e envios",
    icon: (
      <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1Zm13.5-3.5a6 6 0 0 1 0 9M14 9.5a2.5 2.5 0 0 1 0 5" />
    ),
  },
  {
    href: "/contatos",
    label: "Contatos",
    desc: "Base de leads e importação de planilhas",
    icon: (
      <path d="M16 19v-1.5A3.5 3.5 0 0 0 12.5 14h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm10 8v-1.5a3.5 3.5 0 0 0-2.5-3.35M15 5.15a3 3 0 0 1 0 5.7" />
    ),
  },
  {
    href: "/perfis",
    label: "Perfis",
    desc: "Quem envia as mensagens",
    icon: (
      <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0M18.5 8.5l1.5 1.5 3-3" />
    ),
  },
];

function NavLinks({ active }: { active?: string }) {
  return (
    <nav className="flex flex-col gap-1" aria-label="Seções">
      {NAV.map((item) => {
        const isActive = active?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cx(
              "group flex items-start gap-3 rounded-lg px-3 py-2.5 transition",
              isActive ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white",
            )}
          >
            <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {item.icon}
            </svg>
            <span className="flex flex-col">
              <span className="text-sm font-semibold">{item.label}</span>
              <span className="text-xs text-white/50">{item.desc}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveNav() {
  const pathname = usePathname();
  return <NavLinks active={pathname} />;
}

function AiStatus() {
  const [status, setStatus] = useState<{ configured: boolean; model: string; provider: string } | null>(null);
  useEffect(() => {
    fetch("/api/status", { cache: "no-store" })
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);
  if (!status) return null;
  return (
    <div className="rounded-lg bg-white/5 px-3 py-2.5 text-xs">
      <div className="flex items-center gap-2 font-semibold text-white">
        <span className={cx("h-2 w-2 rounded-full", status.configured ? "bg-emerald-400" : "bg-amber-400")} />
        {status.configured ? `${status.provider} conectado` : `${status.provider} não configurado`}
      </div>
      <p className="mt-0.5 text-white/50">
        {status.configured ? `Modelo: ${status.model}` : "Defina ANTHROPIC_API_KEY nas variáveis de ambiente"}
      </p>
    </div>
  );
}

function UserBox() {
  const [me, setMe] = useState<{ name: string; email: string } | null>(null);
  const [sending, setSending] = useState(false);
  const router = useRouter();
  const toast = useToast();
  useEffect(() => {
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setMe)
      .catch(() => setMe(null));
  }, []);
  const signOut = async () => {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  };
  const changePassword = async () => {
    if (!me?.email) return;
    setSending(true);
    const { error } = await sendPasswordResetEmail(me.email);
    setSending(false);
    if (error) toast(authErrorMessage(error.message), "error");
    else toast(`Enviamos para ${me.email} um link para alterar a senha.`);
  };
  const btn =
    "shrink-0 rounded-md border border-white/15 px-2 py-1 font-medium text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-50";
  return (
    <div className="flex flex-col gap-2 rounded-lg px-3 py-2 text-xs text-white/80">
      {me && (
        <div className="min-w-0">
          <p className="truncate font-semibold text-white">{me.name || me.email}</p>
          {me.name && <p className="truncate text-white/50">{me.email}</p>}
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={changePassword} disabled={!me?.email || sending} className={btn}>
          {sending ? "Enviando…" : "Alterar senha"}
        </button>
        <button type="button" onClick={signOut} className={btn}>
          Sair
        </button>
      </div>
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="flex w-full shrink-0 flex-col gap-6 bg-navy px-3 py-5 md:sticky md:top-0 md:h-screen md:w-64">
      <Link href="/campanhas" className="flex items-center gap-2.5 px-3 text-white">
        <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="12" cy="5" r="2" />
          <path d="M12 7v14M5 12H3a9 9 0 0 0 18 0h-2M8 10h8" />
        </svg>
        <span className="text-lg font-semibold tracking-tight">AnchorCRM</span>
      </Link>
      <Suspense fallback={<NavLinks />}>
        <ActiveNav />
      </Suspense>
      <div className="mt-auto flex flex-col gap-2">
        <div className="hidden md:block">
          <AiStatus />
        </div>
        <UserBox />
      </div>
    </aside>
  );
}
