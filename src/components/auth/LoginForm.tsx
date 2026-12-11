"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button, ErrorBox, Field, Input } from "@/components/ui";
import { authErrorMessage, safeNext } from "./messages";

const LINK_ERRORS: Record<string, string> = {
  link: "O link do e-mail expirou ou já foi usado. Entre com seu e-mail e senha, ou peça um novo link.",
};

export function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(LINK_ERRORS[params.get("erro") ?? ""] ?? null);
  const [busy, setBusy] = useState(false);

  // Ao sair da página, não deixa a senha digitada guardada na tela
  useLayoutEffect(
    () => () => {
      setPassword("");
      setBusy(false);
    },
    [],
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(authErrorMessage(error.message));
      setBusy(false);
      return;
    }
    // O proxy decide entre a ferramenta e a tela de aprovação
    router.replace(safeNext(params.get("next")));
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Entrar</h1>
        <p className="mt-1 text-sm text-muted">Use o e-mail e a senha do seu cadastro.</p>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Field label="E-mail" htmlFor="login-email">
        <Input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field
        label="Senha"
        htmlFor="login-password"
        hint={
          <Link href="/recuperar-senha" className="text-brand underline">
            Esqueci minha senha
          </Link>
        }
      >
        <Input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? "Entrando…" : "Entrar"}
      </Button>
      <p className="text-center text-sm text-muted">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-medium text-brand underline">
          Cadastre-se
        </Link>
      </p>
    </form>
  );
}
