"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Button, ErrorBox, Field, Input } from "@/components/ui";
import { authErrorMessage } from "./messages";

export function SignUpForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const router = useRouter();

  const reset = () => {
    setName("");
    setEmail("");
    setPassword("");
    setConfirm("");
    setError(null);
    setBusy(false);
    setSentTo(null);
  };

  // O Next.js guarda o estado da página ao navegar para outra tela.
  // Limpa tudo quando a página sai de cena, para o próximo cadastro começar do zero.
  useLayoutEffect(
    () => () => {
      setName("");
      setEmail("");
      setPassword("");
      setConfirm("");
      setError(null);
      setBusy(false);
      setSentTo(null);
    },
    [],
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    if (password !== confirm) return setError("As senhas não são iguais.");
    setBusy(true);
    const { data, error } = await createClient().auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { name: name.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/aguardando-aprovacao`,
      },
    });
    if (error) {
      setError(authErrorMessage(error.message));
      setBusy(false);
      return;
    }
    // Sem confirmação de e-mail no Supabase: já entra logado e vai para a tela de aprovação
    if (data.session) {
      router.replace("/aguardando-aprovacao");
      router.refresh();
      return;
    }
    setSentTo(email.trim());
    setBusy(false);
  };

  if (sentTo) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">Confirme seu e-mail</h1>
        <p className="text-sm">
          Enviamos um link de confirmação para <b>{sentTo}</b>. Abra o e-mail e clique no link.
        </p>
        <p className="text-sm text-muted">
          Depois disso, o responsável pela ferramenta vai liberar seu acesso. Você recebe a liberação ao entrar de novo.
        </p>
        <div className="mt-2 flex flex-col gap-2">
          <Button variant="primary" onClick={() => router.push("/login")}>
            Ir para o login
          </Button>
          <Button variant="ghost" onClick={reset}>
            Criar outra conta
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold">Criar cadastro</h1>
        <p className="mt-1 text-sm text-muted">Depois de criar, o responsável precisa liberar seu acesso.</p>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Field label="Nome" htmlFor="su-name">
        <Input id="su-name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="E-mail" htmlFor="su-email">
        <Input id="su-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Senha" htmlFor="su-password" hint="Pelo menos 8 caracteres.">
        <Input id="su-password" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label="Confirmar senha" htmlFor="su-confirm">
        <Input id="su-confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? "Criando…" : "Criar cadastro"}
      </Button>
      <p className="text-center text-sm text-muted">
        Já tem conta?{" "}
        <Link href="/login" className="font-medium text-brand underline">
          Entrar
        </Link>
      </p>
    </form>
  );
}
