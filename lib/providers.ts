import type { ProviderConfig, ProviderId } from "./types";

const providerCatalog = [
  {
    id: "openai",
    label: "OpenAI",
    envKey: "OPENAI_API_KEY",
    models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1", "gpt-4.1-mini", "gpt-3.5-turbo"],
    docsUrl: "https://platform.openai.com/docs/api-reference"
  },
  {
    id: "anthropic",
    label: "Anthropic Claude",
    envKey: "ANTHROPIC_API_KEY",
    models: [
      "claude-3-5-sonnet-20240620",
      "claude-3-opus-20240229",
      "claude-3-haiku-20240307"
    ],
    docsUrl: "https://docs.anthropic.com/en/api"
  },
  {
    id: "google",
    label: "Google Gemini",
    envKey: "GOOGLE_API_KEY",
    models: ["gemini-1.5-pro-latest", "gemini-1.5-flash-latest"],
    docsUrl: "https://ai.google.dev/api"
  }
] as const satisfies Array<Omit<ProviderConfig, "hasServerKey">>;

export function resolveProviders(): ProviderConfig[] {
  return providerCatalog.map((provider) => ({
    ...provider,
    hasServerKey: Boolean(process.env[provider.envKey])
  }));
}

export const providersById: Record<
  ProviderId,
  (typeof providerCatalog)[number]
> = providerCatalog.reduce(
  (acc, provider) => {
    acc[provider.id] = provider;
    return acc;
  },
  {} as Record<ProviderId, (typeof providerCatalog)[number]>
);

export function getProvider(providerId: ProviderId): ProviderConfig | undefined {
  const base = providerCatalog.find((provider) => provider.id === providerId);
  if (!base) {
    return undefined;
  }
  return {
    ...base,
    hasServerKey: Boolean(process.env[base.envKey])
  };
}
