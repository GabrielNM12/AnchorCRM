# AnchorCRM

Ferramenta para reativar contatos antigos pelo WhatsApp com mensagens personalizadas pelo Claude (API da Anthropic).

- **Campanhas**: agrupe contatos, gere uma mensagem por pessoa, escolha o perfil que envia e acompanhe o status (pendente, enviado, respondeu, reunião marcada, sem interesse).
- **Contatos**: a base de leads, com importação de planilhas Excel (.xlsx, com escolha de aba) ou CSV, detecção de duplicados por telefone ou e-mail e colunas extras guardadas como contexto.
- **Perfis**: quem envia as mensagens, com papel, história com os contatos, jeito de escrever e exemplo de mensagem. A IA escreve na voz do perfil escolhido.

O envio é manual: o botão **Abrir no WhatsApp** abre a conversa (`wa.me`) com o texto pronto, e a pessoa só confere e envia. Isso evita bloqueio do número e garante revisão humana.

## Como rodar

Requisitos: Node.js 20.9 ou mais novo.

```bash
npm install
cp .env.example .env.local   # no Windows (PowerShell): Copy-Item .env.example .env.local
# edite .env.local e coloque sua ANTHROPIC_API_KEY
npm run dev
```

Abra http://localhost:3000.

### Variáveis de ambiente (`.env.local`)

| Variável | Para que serve | Padrão |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Chave da API do Claude (crie em https://platform.claude.com) | (obrigatória para usar IA) |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` (equilíbrio) ou `claude-haiku-5-5` (mais rápido e barato) | `claude-sonnet-5-5` |
| `DATA_FILE` | Arquivo onde os dados ficam salvos | `./data/anchorcrm.json` |

Sem a chave, o app funciona normalmente, só que as mensagens precisam ser escritas à mão.

## Fluxo sugerido

1. Em **Perfis**, crie o perfil de quem vai enviar (ex.: o chef associado) com bastante contexto.
2. Em **Contatos**, importe a planilha (Excel ou CSV). Use `exemplos/contatos-exemplo.csv` como modelo de colunas.
3. Em **Campanhas**, crie a campanha, defina o perfil padrão e adicione os contatos.
4. Clique em **Gerar com IA**, revise cada mensagem, troque o perfil quando quiser e envie pelo WhatsApp.
5. Atualize o status conforme as respostas chegam.

## Como funciona por dentro

- Next.js 16 (App Router) + Tailwind CSS 4.
- Dados em um arquivo JSON local (`data/anchorcrm.json`, fora do git). A camada fica em `src/lib/db.ts`: para usar Postgres/SQLite depois, basta reimplementar `readDb()` e `mutate()`.
- IA em `src/lib/ai.ts`: usa o SDK oficial `@anthropic-ai/sdk` com saída estruturada (JSON Schema), escreve até 6 mensagens por chamada e nunca envia telefone, e-mail, documentos ou endereço para a IA (`src/lib/privacy.ts`).
- Telefones com mais de um número no mesmo campo ("4834371699, 48996839910") usam o primeiro celular para o WhatsApp; o dado original fica como está.

### Rotas da API

| Rota | Métodos |
| --- | --- |
| `/api/profiles`, `/api/profiles/[id]` | GET, POST / PATCH, DELETE |
| `/api/contacts`, `/api/contacts/[id]` | GET, POST / PATCH, DELETE |
| `/api/contacts/import` | POST `{ contacts, campaignId?, updateExisting? }` |
| `/api/campaigns`, `/api/campaigns/[id]` | GET, POST / GET, PATCH, DELETE |
| `/api/campaigns/[id]/contacts` | POST `{ contactIds }` |
| `/api/messages`, `/api/messages/[id]` | PATCH em lote / PATCH, DELETE |
| `/api/generate` | POST `{ messageIds }` (até 12 por vez) |
| `/api/status` | GET (IA configurada? qual modelo?) |
