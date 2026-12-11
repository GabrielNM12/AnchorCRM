"use client";

import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { Button, ErrorBox, Field, Input } from "@/components/ui";
import { authErrorMessage } from "./messages";
import { sendPasswordResetEmail } from "./password";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Começa do zero sempre que a página é aberta de novo
  useLayoutEffect(
    () => () => {
      setEmail("");
      setError(null);
      setBusy(false);
      setSentTo(null);
    },
    [],
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await sendPasswordResetEmail(email);
    setBusy(false);
    if (error) return setError(authErrorMessage(error.message));
    setSentTo(email.trim());
  };

  if (sentTo) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Confira seu e-mail</h1>
        <p className="text-sm">
          Se existir uma conta com <b>{sentTo}</b>, enviamos um link para criar uma nova senha. Ele vale por pouco tempo e só
          pode ser usado uma vez.
        </p>
        <p className="text-sm text-muted">Não chegou? Veja a caixa de spam ou peça de novo em alguns minutos.</p>
        <Link href="/login" className="mt-2 text-sm font-medium text-brand underline">
          Voltar para o login
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Recuperar senha</h1>
        <p className="mt-1 text-sm text-muted">Informe o e-mail do cadastro. Enviaremos um link para você criar uma nova senha.</p>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Field label="E-mail" htmlFor="fp-email">
        <Input id="fp-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? "Enviando…" : "Enviar link"}
      </Button>
      <p className="text-center text-sm text-muted">
        Lembrou?{" "}
        <Link href="/login" className="font-medium text-brand underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}
