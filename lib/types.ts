export type ConversationRole = "system" | "user" | "assistant";

export type ConversationMessage = {
  id: string;
  role: ConversationRole;
  content: string;
  createdAt: number;
  finishReason?: string;
};

export type ProviderId = "openai" | "anthropic" | "google";

export type ProviderConfig = {
  id: ProviderId;
  label: string;
  envKey: string;
  models: string[];
  hasServerKey: boolean;
  docsUrl: string;
};

export type ProviderMap = Record<string, ProviderConfig>;

export type ChatRequestBody = {
  provider: ProviderId;
  model: string;
  messages: Array<{ role: ConversationRole; content: string }>;
  apiKey?: string;
  temperature?: number;
};

export type ChatCompletionResponse = {
  message: string;
  finishReason: string;
};
