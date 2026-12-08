"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui";

export function PendingApproval() {
  const [email, setEmail] = useState("");
  const [checking, setChecking] = useState(false);
  const [stillPending, setStillPending] = useState(false);
  const router = useRouter();

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setEmail(data.user?.email ?? ""));
  }, []);

  const signOut = async () => {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid h-11 w-11 place-items-center rounded-full bg-warn-soft text-warn" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      </div>
      <div>
        <h1 className="text-xl font-semibold">Cadastro recebido</h1>
        <p className="mt-2 text-sm">
          Seu acesso ao AnchorCRM precisa ser liberado pelo responsável pela ferramenta. Ele já pode ver seu cadastro
          {email ? (
            <>
              {" "}
              (<b>{email}</b>)
            </>
          ) : null}{" "}
          e vai liberar em breve.
        </p>
        <p className="mt-2 text-sm text-muted">Quando for liberado, clique em &quot;Verificar de novo&quot; ou entre outra vez.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Button
          variant="primary"
          disabled={checking}
          onClick={async () => {
            setChecking(true);
            setStillPending(false);
            const r = await fetch("/api/me", { cache: "no-store" }).catch(() => null);
            if (r?.ok && (await r.json()).approved) {
              router.replace("/campanhas");
              router.refresh();
              return;
            }
            setChecking(false);
            setStillPending(true);
          }}
        >
          {checking ? "Verificando…" : "Verificar de novo"}
        </Button>
        {stillPending && <p className="text-center text-sm text-muted">Ainda não foi liberado. Tente de novo mais tarde.</p>}
        <Button variant="ghost" onClick={signOut}>
          Sair
        </Button>
      </div>
    </div>
  );
}
