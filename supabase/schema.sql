-- =====================================================================
-- AnchorCRM — estrutura do banco no Supabase
--
-- Como usar: no painel do Supabase, abra SQL Editor > New query,
-- cole este arquivo inteiro e clique em Run.
-- Pode rodar de novo depois (ex.: após atualizar o app): ele não apaga dados.
--
-- Acesso: qualquer pessoa pode criar conta, mas só usa a ferramenta
-- depois que alguém liberar. Para liberar um cadastro:
--   Table Editor > app_users > marque "approved" como true na linha da pessoa
-- ou rode:
--   update public.app_users set approved = true where email = 'pessoa@exemplo.com';
-- =====================================================================

-- ---------------------------------------------------------------------
-- Usuários da ferramenta (um registro por conta criada no cadastro)
-- ---------------------------------------------------------------------
create table if not exists public.app_users (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null default '',
  name        text not null default '',
  approved    boolean not null default false,
  approved_at timestamptz,
  created_at  timestamptz not null default now()
);

comment on table public.app_users is
  'Contas da ferramenta. Marque approved = true para liberar o acesso de alguém.';
comment on column public.app_users.approved is
  'true = pode usar a ferramenta. Novos cadastros entram como false.';

-- Cria o registro em app_users sempre que alguém se cadastra
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.app_users (id, email, name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Guarda quando o acesso foi liberado
create or replace function public.set_approved_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.approved and not coalesce(old.approved, false) then
    new.approved_at := now();
  elsif not new.approved then
    new.approved_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists app_users_approved_at on public.app_users;
create trigger app_users_approved_at
  before update of approved on public.app_users
  for each row execute function public.set_approved_at();

-- true quando quem está logado tem acesso liberado (usado nas regras de acesso)
create or replace function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_users
    where id = auth.uid() and approved
  );
$$;

-- ---------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Perfis: quem envia as mensagens
-- ---------------------------------------------------------------------
create table if not exists public.sender_profiles (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(btrim(name)) > 0),
  role           text not null default '',
  company        text not null default '',
  phone          text not null default '',
  context        text not null default '',
  style          text not null default '',
  sample_message text not null default '',
  signature      text not null default '',
  created_by     uuid default auth.uid() references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Contatos (leads)
-- ---------------------------------------------------------------------
create table if not exists public.contacts (
  id         uuid primary key default gen_random_uuid(),
  name       text not null default '',
  phone      text not null default '',
  email      text not null default '',
  company    text not null default '',
  job_title  text not null default '',
  notes      text not null default '',
  extra      jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contacts_name_idx on public.contacts (name);

-- ---------------------------------------------------------------------
-- Campanhas
-- ---------------------------------------------------------------------
create table if not exists public.campaigns (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (length(btrim(name)) > 0),
  goal               text not null default '',
  tone               text not null default 'Próximo e caloroso',
  max_chars          integer not null default 450 check (max_chars between 120 and 1500),
  instructions       text not null default '',
  default_profile_id uuid references public.sender_profiles (id) on delete set null,
  created_by         uuid default auth.uid() references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Mensagens: cada contato dentro de uma campanha, com texto e status
-- ---------------------------------------------------------------------
create table if not exists public.campaign_messages (
  id                        uuid primary key default gen_random_uuid(),
  campaign_id               uuid not null references public.campaigns (id) on delete cascade,
  contact_id                uuid not null references public.contacts (id) on delete cascade,
  profile_id                uuid references public.sender_profiles (id) on delete set null,
  body                      text not null default '',
  status                    text not null default 'pendente'
                            check (status in ('pendente', 'enviado', 'respondeu', 'reuniao', 'sem_interesse')),
  ai_generated              boolean not null default false,
  generated_with_profile_id uuid references public.sender_profiles (id) on delete set null,
  sent_at                   timestamptz,
  created_by                uuid default auth.uid() references auth.users (id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (campaign_id, contact_id)
);

create index if not exists campaign_messages_campaign_idx on public.campaign_messages (campaign_id);
create index if not exists campaign_messages_contact_idx on public.campaign_messages (contact_id);
create index if not exists campaign_messages_profile_idx on public.campaign_messages (profile_id);
create index if not exists campaigns_default_profile_idx on public.campaigns (default_profile_id);

-- updated_at em todas as tabelas de dados
drop trigger if exists set_updated_at on public.sender_profiles;
create trigger set_updated_at before update on public.sender_profiles
  for each row execute function public.set_updated_at();
drop trigger if exists set_updated_at on public.contacts;
create trigger set_updated_at before update on public.contacts
  for each row execute function public.set_updated_at();
drop trigger if exists set_updated_at on public.campaigns;
create trigger set_updated_at before update on public.campaigns
  for each row execute function public.set_updated_at();
drop trigger if exists set_updated_at on public.campaign_messages;
create trigger set_updated_at before update on public.campaign_messages
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Resumo das campanhas (contagens para a lista de campanhas)
-- security_invoker: respeita as mesmas regras de acesso das tabelas
-- ---------------------------------------------------------------------
create or replace view public.campaign_summaries
with (security_invoker = true) as
select
  c.*,
  count(m.id)::int                                                        as total,
  count(m.id) filter (where btrim(m.body) <> '')::int                     as with_message,
  count(m.id) filter (where m.status <> 'pendente')::int                  as sent,
  count(m.id) filter (where m.status in ('respondeu', 'reuniao'))::int    as replied
from public.campaigns c
left join public.campaign_messages m on m.campaign_id = c.id
group by c.id;

-- ---------------------------------------------------------------------
-- Regras de acesso (RLS)
-- Dados: só usuários logados E aprovados leem e alteram.
-- app_users: cada um só vê o próprio registro e ninguém se aprova sozinho.
-- ---------------------------------------------------------------------
alter table public.app_users         enable row level security;
alter table public.sender_profiles   enable row level security;
alter table public.contacts          enable row level security;
alter table public.campaigns         enable row level security;
alter table public.campaign_messages enable row level security;

drop policy if exists "ver o proprio cadastro" on public.app_users;
create policy "ver o proprio cadastro" on public.app_users
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "aprovados acessam perfis" on public.sender_profiles;
create policy "aprovados acessam perfis" on public.sender_profiles
  for all to authenticated
  using ((select public.is_approved()))
  with check ((select public.is_approved()));

drop policy if exists "aprovados acessam contatos" on public.contacts;
create policy "aprovados acessam contatos" on public.contacts
  for all to authenticated
  using ((select public.is_approved()))
  with check ((select public.is_approved()));

drop policy if exists "aprovados acessam campanhas" on public.campaigns;
create policy "aprovados acessam campanhas" on public.campaigns
  for all to authenticated
  using ((select public.is_approved()))
  with check ((select public.is_approved()));

drop policy if exists "aprovados acessam mensagens" on public.campaign_messages;
create policy "aprovados acessam mensagens" on public.campaign_messages
  for all to authenticated
  using ((select public.is_approved()))
  with check ((select public.is_approved()));

-- Permissões da API (as regras acima continuam valendo por cima delas)
revoke all on public.app_users, public.sender_profiles, public.contacts,
              public.campaigns, public.campaign_messages, public.campaign_summaries from anon;
grant select on public.app_users to authenticated;
grant select, insert, update, delete on public.sender_profiles, public.contacts,
                                        public.campaigns, public.campaign_messages to authenticated;
grant select on public.campaign_summaries to authenticated;
revoke execute on function public.is_approved() from public, anon;
grant execute on function public.is_approved() to authenticated;
