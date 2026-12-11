# AnchorCRM

Ferramenta para reativar contatos antigos pelo WhatsApp com mensagens personalizadas pelo Claude (API da Anthropic).

- **Campanhas**: agrupe contatos, gere uma mensagem por pessoa, escolha o perfil que envia e acompanhe o status (pendente, enviado, respondeu, reunião marcada, sem interesse).
- **Contatos**: a base de leads, com importação de planilhas Excel (.xlsx, com escolha de aba) ou CSV, detecção de duplicados por telefone ou e-mail e colunas extras guardadas como contexto.
- **Perfis**: quem envia as mensagens, com papel, história com os contatos, jeito de escrever e exemplo de mensagem. A IA escreve na voz do perfil escolhido.
- **Acesso**: login com e-mail e senha, recuperação de senha por e-mail e aviso por e-mail ao admin a cada novo cadastro. Qualquer pessoa pode se cadastrar, mas só usa a ferramenta depois que o responsável liberar o cadastro no Supabase.

O envio é manual: o botão **Abrir no WhatsApp** abre a conversa (`wa.me`) com o texto pronto, e a pessoa só confere e envia. Isso evita bloqueio do número e garante revisão humana.

## 1. Criar o banco no Supabase

1. Crie um projeto em https://supabase.com.
2. Abra **SQL Editor > New query**, cole todo o conteúdo de [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**. O script pode ser rodado de novo depois sem apagar dados.
3. Em **Authentication > URL Configuration**:
   - **Site URL**: `https://anchor-crm-blush.vercel.app` (o endereço publicado).
   - **Redirect URLs**: adicione `https://anchor-crm-blush.vercel.app/**` e `http://localhost:3000/**`.
   Sem isso, os links dos e-mails (confirmação de cadastro e troca de senha) caem no localhost: o Supabase só manda para endereços dessa lista e, fora dela, usa a Site URL.
4. Confirmação de e-mail (opcional): em **Authentication > Sign In / Providers > Email**, a opção **Confirm email** vem ligada. Com ela, a pessoa precisa clicar no link do e-mail antes de pedir acesso. Como você já libera cada cadastro manualmente, pode desligar se preferir.

5. Links que funcionam em outro aparelho (recomendado): por padrão, o link do e-mail só funciona no mesmo navegador em que a pessoa se cadastrou ou pediu a troca de senha. Para funcionar em qualquer aparelho (ex.: cadastro no computador, e-mail aberto no celular), em **Authentication > Emails** troque o link destes modelos:
   - **Confirm signup**: `<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email&next=/aguardando-aprovacao">Confirmar e-mail</a>`
   - **Reset Password**: `<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/nova-senha">Criar nova senha</a>`
6. Limite de e-mails: o envio padrão do Supabase manda poucos e-mails por hora e serve para testes. Para uso real, configure um SMTP próprio em **Authentication > Emails > SMTP Settings** (a Resend, usada no aviso ao admin, também oferece SMTP).

## 2. Rodar no computador

Requisitos: Node.js 20.9 ou mais novo.

```bash
npm install
cp .env.example .env.local   # no Windows (PowerShell): Copy-Item .env.example .env.local
npm run dev
```

Preencha o `.env.local`:

| Variável | Onde pegar |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Project Settings > API Keys (Project URL) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > Project Settings > API Keys > Publishable key (`sb_publishable_...`) |
| `ANTHROPIC_API_KEY` | https://platform.claude.com > API Keys |
| `ANTHROPIC_MODEL` | Opcional. `claude-sonnet-5-5` (padrão) ou `claude-haiku-5-5` |

A publishable key pode ir para o navegador: quem protege os dados são as regras de acesso (RLS) do banco.

Abra http://localhost:3000.

## 3. Liberar acesso (aprovar cadastros)

1. A pessoa cria a conta em **/cadastro** e vê a tela "Cadastro recebido".
2. No Supabase, abra **Table Editor > app_users**, encontre a pessoa e marque **approved** como `true`.
   Ou, no SQL Editor: `update public.app_users set approved = true where email = 'pessoa@exemplo.com';`
3. A pessoa clica em **Verificar de novo** (ou entra outra vez) e passa a usar a ferramenta.

Para tirar o acesso, volte **approved** para `false`. O primeiro cadastro (o seu) também precisa ser aprovado assim.

Todos os usuários aprovados veem e editam os mesmos dados (perfis, contatos e campanhas).

### Aviso por e-mail de novos cadastros

Cada cadastro novo manda um e-mail ao admin avisando que há alguém para liberar. O aviso sai do próprio Supabase (gatilho na tabela `app_users`) pela [Resend](https://resend.com):

1. Crie uma conta na Resend e gere uma API key. Sem configurar domínio, a Resend entrega no e-mail do dono da conta: use esse e-mail como admin.
2. No SQL Editor, rode [`supabase/notificar-admin.sql`](supabase/notificar-admin.sql).
3. Numa nova consulta, guarde as configurações no Vault (troque os valores):
   ```sql
   select vault.create_secret('re_SUA_CHAVE_DA_RESEND', 'anchorcrm_resend_api_key');
   select vault.create_secret('voce@exemplo.com', 'anchorcrm_admin_email');
   select vault.create_secret('https://anchor-crm-blush.vercel.app', 'anchorcrm_app_url');
   ```
   Vários admins: separe por vírgula. Com domínio verificado na Resend, defina também `anchorcrm_email_from` (ex.: `AnchorCRM <avisos@seudominio.com>`).

Sem essas configurações o cadastro funciona normalmente, só o aviso não sai. Para ver os últimos envios: `select * from net._http_response order by created desc limit 10;`

### Trocar a senha

- Na tela de login, **Esqueci minha senha** envia um link por e-mail.
- Dentro da ferramenta, **Alterar senha** (barra lateral) envia o mesmo link para o e-mail de quem está logado.
- O link abre **/nova-senha**, onde a pessoa define a senha nova. Tudo pelo Supabase Auth.

## 4. Migrar os dados locais (uma vez)

Se você já usava a versão anterior, os dados estão em `data/anchorcrm.json`. Para levá-los ao Supabase:

1. Copie a **Secret key** (`sb_secret_...`) em Supabase > Project Settings > API Keys.
2. Adicione no `.env.local`: `SUPABASE_SECRET_KEY=sb_secret_...`
3. Rode `npm run migrar`.
4. Apague a linha `SUPABASE_SECRET_KEY` do `.env.local`. Essa chave ignora as regras de acesso: nunca a coloque na Vercel nem compartilhe.

O script mantém os mesmos ids, então pode ser rodado de novo sem duplicar. O arquivo local não é alterado.

## 5. Publicar na Vercel

1. Envie o código para o GitHub (`git push`).
2. Na Vercel: **Add New > Project**, importe o repositório `AnchorCRM`. O framework (Next.js) é detectado sozinho.
3. Em **Environment Variables**, cadastre `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `ANTHROPIC_API_KEY` e `ANTHROPIC_MODEL` (os mesmos valores do `.env.local`, sem a `SUPABASE_SECRET_KEY`). Cadastre antes do primeiro deploy: as variáveis `NEXT_PUBLIC_` entram no build.
4. Clique em **Deploy**.
5. Volte ao Supabase (**Authentication > URL Configuration**) e confira o endereço da Vercel em **Site URL** e em **Redirect URLs** (passo 3 da seção 1). Sem isso, os links dos e-mails apontam para o localhost.

A geração de mensagens usa até 60 segundos por chamada (`maxDuration`), dentro do limite do plano gratuito da Vercel.

## Como funciona por dentro

- Next.js 16 (App Router) + Tailwind CSS 4, pronto para a Vercel.
- **Banco e login**: Supabase (`@supabase/ssr`). O `src/proxy.ts` renova a sessão a cada requisição, manda quem não está logado para `/login` e quem não foi aprovado para `/aguardando-aprovacao`. As rotas da API respondem 401/403.
- **Regras de acesso (RLS)**: definidas em `supabase/schema.sql`. Só usuários logados e aprovados leem ou alteram dados; ninguém consegue se aprovar sozinho.
- **Dados**: `src/lib/data.ts` faz todas as consultas com a sessão de quem está logado.
- **IA**: `src/lib/ai.ts` usa o SDK oficial `@anthropic-ai/sdk` com saída estruturada (JSON Schema), escreve até 6 mensagens por chamada e nunca envia telefone, e-mail, documentos ou endereço para a IA (`src/lib/privacy.ts`).
- Telefones com mais de um número no mesmo campo usam o primeiro celular para o WhatsApp; o dado original fica como está.

### Tabelas

| Tabela | Conteúdo |
| --- | --- |
| `app_users` | Contas da ferramenta e o campo `approved` (liberação) |
| `sender_profiles` | Perfis de quem envia |
| `contacts` | Contatos/leads, com `extra` (colunas da planilha) em JSON |
| `campaigns` | Campanhas |
| `campaign_messages` | Cada contato numa campanha: mensagem, perfil e status |
| `campaign_summaries` (view) | Contagens por campanha |

### Rotas da API

| Rota | Métodos |
| --- | --- |
| `/api/profiles`, `/api/profiles/[id]` | GET, POST / PATCH, DELETE |
| `/api/contacts`, `/api/contacts/[id]` | GET, POST, DELETE em lote / PATCH, DELETE |
| `/api/contacts/import` | POST `{ contacts, campaignId?, updateExisting? }` |
| `/api/campaigns`, `/api/campaigns/[id]` | GET, POST / GET, PATCH, DELETE |
| `/api/campaigns/[id]/contacts` | POST `{ contactIds }` |
| `/api/messages`, `/api/messages/[id]` | PATCH em lote / PATCH, DELETE |
| `/api/generate` | POST `{ messageIds }` (até 12 por vez) |
| `/api/me` | GET (quem está logado) |
| `/api/status` | GET (IA configurada? qual modelo?) |
