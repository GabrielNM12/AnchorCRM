"use client";

import { createClient } from "@/lib/supabase/client";

/**
 * Pede ao Supabase o e-mail com o link para criar uma nova senha.
 * O link volta para /auth/callback, que abre a sessão e leva para /nova-senha.
 */
export function sendPasswordResetEmail(email: string) {
  return createClient().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/auth/callback?next=/nova-senha`,
  });
}
