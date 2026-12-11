"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button, ErrorBox, Field, Input, Loading } from "@/components/ui";
import { authErrorMessage } from "./messages";

/** Aberta pelo link do e-mail: o callback já abriu a sessão, aqui só se define a senha nova. */
export function NewPasswordForm() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  useLayoutEffect(
    () => () => {
      setPassword("");
      setConfirm("");
      setError(null);
      setBusy(false);
      setDone(false);
    },
    [],
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    if (password !== confirm) return setError("As senhas não são iguais.");
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(authErrorMessage(error.message));
    setDone(true);
  };

  if (email === undefined) return <Loading label="Abrindo…" />;

  if (email === null) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Link expirado</h1>
        <p className="text-sm">Este link para criar uma nova senha expirou ou já foi usado.</p>
        <Link href="/recuperar-senha" className="mt-2 text-sm font-medium text-brand underline">
          Pedir um novo link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Senha alterada</h1>
        <p className="text-sm">A senha de <b>{email}</b> foi trocada. Use a nova senha nos próximos acessos.</p>
        <Button
          variant="primary"
          onClick={() => {
            router.replace("/campanhas");
            router.refresh();
          }}
        >
          Continuar
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Criar nova senha</h1>
        <p className="mt-1 text-sm text-muted">
          Conta: <b className="text-ink">{email}</b>
        </p>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Field label="Nova senha" htmlFor="np-password" hint="Pelo menos 8 caracteres.">
        <Input id="np-password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label="Confirmar nova senha" htmlFor="np-confirm">
        <Input id="np-confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? "Salvando…" : "Salvar nova senha"}
      </Button>
    </form>
  );
}
