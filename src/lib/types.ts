export type MessageStatus =
  | "pendente"
  | "enviado"
  | "respondeu"
  | "reuniao"
  | "sem_interesse";

export const MESSAGE_STATUS: { value: MessageStatus; label: string }[] = [
  { value: "pendente", label: "Pendente" },
  { value: "enviado", label: "Enviado" },
  { value: "respondeu", label: "Respondeu" },
  { value: "reuniao", label: "Reunião marcada" },
  { value: "sem_interesse", label: "Sem interesse" },
];

/** Quem envia as mensagens (ex.: o chef associado). */
export interface Profile {
  id: string;
  name: string;
  /** Quem a pessoa é para os contatos. Ex.: "chef que preparou os jantares" */
  role: string;
  /** Empresa/marca que o perfil representa agora. */
  company: string;
  /** Número de WhatsApp de quem envia (apenas referência). */
  phone: string;
  /** História e contexto da relação com os contatos. */
  context: string;
  /** Como a pessoa escreve: vocabulário, formalidade, emojis… */
  style: string;
  /** Exemplo real de mensagem escrita pela pessoa (opcional). */
  sampleMessage: string;
  signature: string;
  createdAt: string;
  updatedAt: string;
}

export interface Contact {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  jobTitle: string;
  notes: string;
  /** Colunas extras vindas do CSV (data do jantar, ocasião…). */
  extra: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  goal: string;
  tone: string;
  maxChars: number;
  instructions: string;
  defaultProfileId: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Um contato dentro de uma campanha, com a mensagem e o status do envio. */
export interface CampaignMessage {
  id: string;
  campaignId: string;
  contactId: string;
  profileId: string | null;
  body: string;
  status: MessageStatus;
  aiGenerated: boolean;
  /** Perfil usado quando a mensagem foi gerada pela IA. */
  generatedWithProfileId: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Database {
  version: 1;
  profiles: Profile[];
  contacts: Contact[];
  campaigns: Campaign[];
  messages: CampaignMessage[];
}

export interface CampaignSummary extends Campaign {
  stats: CampaignStats;
}

export interface CampaignStats {
  total: number;
  withMessage: number;
  sent: number;
  replied: number;
}

export interface CampaignDetail {
  campaign: Campaign;
  messages: (CampaignMessage & { contact: Contact })[];
}

export const TONES = [
  "Próximo e caloroso",
  "Profissional e direto",
  "Descontraído e bem-humorado",
];
