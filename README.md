# AnchorCRM

Ferramenta para reativar contatos antigos pelo WhatsApp com mensagens personalizadas por IA (Grok, da xAI).

- **Campanhas**: agrupe contatos, gere uma mensagem por pessoa, escolha o perfil que envia e acompanhe o status (pendente, enviado, respondeu, reunião marcada, sem interesse).
- **Contatos**: a base de leads, com importação de CSV (Excel/Google Sheets), detecção de duplicados por telefone ou e-mail e colunas extras guardadas como contexto.
- **Perfis**: quem envia as mensagens, com papel, história com os contatos, jeito de escrever e exemplo de mensagem. A IA escreve na voz do perfil escolhido.

O envio é manual: o botão **Abrir no WhatsApp** abre a conversa (`wa.me`) com o texto pronto, e a pessoa só confere e envia. Isso evita bloqueio do número e garante revisão humana.

## Como rodar

Requisitos: Node.js 20.9 ou mais novo.

```bash
npm install
cp .env.example .env.local   # no Windows (PowerShell): Copy-Item .env.example .env.local
# edite .env.local e coloque sua XAI_API_KEY
npm run dev
```

Abra http://localhost:3000.

### Variáveis de ambiente (`.env.local`)

| Variável | Para que serve | Padrão |
| --- | --- | --- |
| `XAI_API_KEY` | Chave da API do Grok (crie em https://console.x.ai) | (obrigatória para usar IA) |
| `XAI_MODEL` | Modelo usado para escrever | `grok-4.7` |
| `XAI_BASE_URL` | Endereço da API (compatível com OpenAI) | `https://api.x.ai/v1` |
| `XAI_TEMPERATURE` | Criatividade, de 0 a 2 (opcional) | padrão do modelo |
| `DATA_FILE` | Arquivo onde os dados ficam salvos | `./data/anchorcrm.json` |

Sem a chave, o app funciona normalmente, só que as mensagens precisam ser escritas à mão.

## Fluxo sugerido

1. Em **Perfis**, crie o perfil de quem vai enviar (ex.: o chef associado) com bastante contexto.
2. Em **Contatos**, importe o CSV. Use `exemplos/contatos-exemplo.csv` como modelo de colunas.
3. Em **Campanhas**, crie a campanha, defina o perfil padrão e adicione os contatos.
4. Clique em **Gerar com IA**, revise cada mensagem, troque o perfil quando quiser e envie pelo WhatsApp.
5. Atualize o status conforme as respostas chegam.

## Como funciona por dentro

- Next.js 16 (App Router) + Tailwind CSS 4.
- Dados em um arquivo JSON local (`data/anchorcrm.json`, fora do git). A camada fica em `src/lib/db.ts`: para usar Postgres/SQLite depois, basta reimplementar `readDb()` e `mutate()`.
- IA em `src/lib/ai.ts`: chama `POST {XAI_BASE_URL}/chat/completions`, escreve até 6 mensagens por chamada e nunca envia telefone ou e-mail para a IA.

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
