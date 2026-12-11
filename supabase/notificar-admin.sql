-- =====================================================================
-- AnchorCRM — e-mail para o admin quando alguém cria uma conta
--
-- O Supabase só envia os e-mails de login; o aviso usa a Resend
-- (https://resend.com, plano gratuito). Sem configurar domínio, a Resend
-- entrega no e-mail do dono da conta Resend: use esse e-mail como admin.
--
-- 1) Rode supabase/schema.sql antes (cria a tabela app_users).
-- 2) Rode ESTE arquivo inteiro no SQL Editor. Pode rodar de novo.
-- 3) Guarde as configurações no Vault, numa consulta separada (troque os valores):
--
--      select vault.create_secret('re_SUA_CHAVE_DA_RESEND', 'anchorcrm_resend_api_key');
--      select vault.create_secret('voce@exemplo.com', 'anchorcrm_admin_email');
--      select vault.create_secret('https://anchor-crm-blush.vercel.app', 'anchorcrm_app_url');
--
--    Opcional, com domínio verificado na Resend:
--      select vault.create_secret('AnchorCRM <avisos@seudominio.com>', 'anchorcrm_email_from');
--
--    Vários admins: separe por vírgula ('a@x.com, b@x.com').
--    Para trocar um valor depois:
--      select vault.update_secret(
--        (select id from vault.secrets where name = 'anchorcrm_admin_email'),
--        'novo@exemplo.com');
--
-- Sem os segredos, o cadastro funciona normalmente e só o aviso não sai.
-- Envios recentes e erros: select * from net._http_response order by created desc limit 10;
-- =====================================================================

create extension if not exists pg_net with schema extensions;

create or replace function public.notify_admin_new_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key   text;
  v_to    text;
  v_from  text;
  v_app   text;
  v_name  text;
  v_email text;
  v_when  text;
  v_html  text;
begin
  -- Cadastro já liberado (ex.: criado à mão) não precisa de aviso
  if new.approved then
    return new;
  end if;

  select decrypted_secret into v_key  from vault.decrypted_secrets where name = 'anchorcrm_resend_api_key' limit 1;
  select decrypted_secret into v_to   from vault.decrypted_secrets where name = 'anchorcrm_admin_email' limit 1;
  select decrypted_secret into v_from from vault.decrypted_secrets where name = 'anchorcrm_email_from' limit 1;
  select decrypted_secret into v_app  from vault.decrypted_secrets where name = 'anchorcrm_app_url' limit 1;

  if coalesce(btrim(v_key), '') = '' or coalesce(btrim(v_to), '') = '' then
    raise log 'AnchorCRM: aviso de novo cadastro não enviado (faltam segredos no Vault)';
    return new;
  end if;

  v_from  := coalesce(nullif(btrim(v_from), ''), 'AnchorCRM <onboarding@resend.dev>');
  v_name  := replace(replace(replace(coalesce(nullif(btrim(new.name), ''), '(sem nome)'), '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
  v_email := replace(replace(replace(new.email, '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
  v_when  := to_char(new.created_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI');

  v_html := format(
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#152033;max-width:560px">'
    || '<h2 style="margin:0 0 12px;font-size:20px">Novo cadastro aguardando liberação</h2>'
    || '<p style="margin:0 0 16px"><b>Nome:</b> %s<br><b>E-mail:</b> %s<br><b>Quando:</b> %s</p>'
    || '<p style="margin:0 0 8px">Para liberar o acesso: no Supabase, abra <b>Table Editor &gt; app_users</b> '
    || 'e marque <b>approved</b> como <b>true</b> na linha dessa pessoa.</p>'
    || '<p style="margin:0 0 16px;color:#5b6678">Ou rode no SQL Editor:<br>'
    || '<code style="background:#f3f5f8;padding:2px 4px">update public.app_users set approved = true where email = ''%s'';</code></p>'
    || '%s'
    || '<p style="margin:16px 0 0;color:#5b6678;font-size:13px">Se não reconhece este cadastro, não faça nada: sem liberação a pessoa não acessa a ferramenta.</p>'
    || '</div>',
    v_name,
    v_email,
    v_when,
    replace(v_email, '''', ''''''),
    case
      when coalesce(btrim(v_app), '') <> '' then
        format('<p style="margin:0"><a href="%s" style="color:#2357c6">Abrir o AnchorCRM</a></p>', btrim(v_app))
      else ''
    end
  );

  -- Envio assíncrono: o pg_net manda depois que o cadastro é gravado
  perform net.http_post(
    url     := 'https://api.resend.com/emails',
    body    := jsonb_build_object(
                 'from', v_from,
                 'to', to_jsonb(array_remove(string_to_array(replace(v_to, ' ', ''), ','), '')),
                 'subject', 'AnchorCRM: ' || coalesce(nullif(btrim(new.name), ''), new.email) || ' pediu acesso',
                 'html', v_html
               ),
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer ' || btrim(v_key)
               )
  );

  return new;
exception
  when others then
    -- Nunca impede o cadastro por causa do aviso
    raise warning 'AnchorCRM: falha ao preparar aviso de novo cadastro: %', sqlerrm;
    return new;
end;
$$;

revoke execute on function public.notify_admin_new_signup() from public, anon, authenticated;

drop trigger if exists notify_admin_new_signup on public.app_users;
create trigger notify_admin_new_signup
  after insert on public.app_users
  for each row execute function public.notify_admin_new_signup();
