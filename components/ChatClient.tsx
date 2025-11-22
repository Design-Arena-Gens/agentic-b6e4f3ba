"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ConversationMessage,
  ProviderConfig,
  ProviderMap
} from "@/lib/types";
import { providersById } from "@/lib/providers";
import { fetchJSON } from "@/lib/fetch";

type ApiProviderResponse = {
  providers: ProviderConfig[];
};

const defaultSystemPrompt =
  "You are Luma, an expert AI operations assistant. Answer with clarity, cite concrete steps, and mention risky assumptions explicitly.";

const randomId = (): string => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2);
};

const createSystemMessage = (): ConversationMessage => ({
  id: randomId(),
  role: "system",
  content: defaultSystemPrompt,
  createdAt: Date.now()
});

type ProviderKeyMap = Record<string, string>;

const localStorageKey = "agentic-provider-keys";

export default function ChatClient(): JSX.Element {
  const [providerConfigs, setProviderConfigs] = useState<ProviderConfig[]>([]);
  const [providerKeys, setProviderKeys] = useState<ProviderKeyMap>({});
  const [messages, setMessages] = useState<ConversationMessage[]>(() => [
    createSystemMessage()
  ]);
  const [input, setInput] = useState("");
  const [selectedProvider, setSelectedProvider] = useState<string>("openai");
  const [selectedModel, setSelectedModel] = useState<string>("gpt-4o-mini");
  const [isLoading, setIsLoading] = useState(false);
  const [status, setStatus] = useState<string>("Select a provider to begin.");
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(localStorageKey);
    if (stored) {
      try {
        setProviderKeys(JSON.parse(stored));
      } catch (err) {
        console.error("Failed to parse provider keys", err);
      }
    }
  }, []);

  useEffect(() => {
    fetchJSON<ApiProviderResponse>("/api/providers")
      .then((data) => {
        setProviderConfigs(data.providers);
        if (data.providers.length > 0) {
          const first = data.providers[0];
          setSelectedProvider((current) =>
            data.providers.some((p) => p.id === current) ? current : first.id
          );
          setSelectedModel((current) =>
            first.models.includes(current) ? current : first.models[0]
          );
        }
      })
      .catch((err: unknown) => {
        console.error(err);
        setError(
          "Unable to load provider configuration. Check API route or server logs."
        );
      });
  }, []);

  useEffect(() => {
    window.localStorage.setItem(
      localStorageKey,
      JSON.stringify(providerKeys ?? {})
    );
  }, [providerKeys]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const activeProvider = useMemo(
    () => providerConfigs.find((config) => config.id === selectedProvider),
    [providerConfigs, selectedProvider]
  );

  useEffect(() => {
    if (!activeProvider) {
      return;
    }
    if (!activeProvider.models.includes(selectedModel)) {
      setSelectedModel(activeProvider.models[0]);
    }
  }, [activeProvider, selectedModel]);

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!input.trim() || !activeProvider || isLoading) {
        return;
      }
      setError(null);
      setIsLoading(true);
      const userMessage: ConversationMessage = {
        id: randomId(),
        role: "user",
        content: input.trim(),
        createdAt: Date.now()
      };
      setMessages((prev) => [...prev, userMessage]);
      setInput("");
      setStatus("Contacting provider…");

      const history = [...messages, userMessage];
      const clientSuppliedKey = providerKeys[activeProvider.id];

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            provider: activeProvider.id,
            model: selectedModel,
            messages: history.map((msg) => ({
              role: msg.role,
              content: msg.content
            })),
            apiKey: clientSuppliedKey || undefined
          })
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(
            payload?.error || `Request failed with status ${response.status}`
          );
        }

        const payload = (await response.json()) as {
          message: string;
          finishReason: string;
        };

        const assistantMessage: ConversationMessage = {
          id: randomId(),
          role: "assistant",
          content: payload.message,
          createdAt: Date.now(),
          finishReason: payload.finishReason
        };

        setMessages((prev) => [...prev, assistantMessage]);
        setStatus(
          `${activeProvider.label} • ${selectedModel} • ${new Date().toLocaleTimeString()}`
        );
      } catch (err) {
        console.error(err);
        const message =
          err instanceof Error
            ? err.message
            : "Unexpected error while calling the provider.";
        setError(message);
        setStatus("Request failed. Check your key, quota, or model selection.");
      } finally {
        setIsLoading(false);
      }
    },
    [activeProvider, input, isLoading, messages, providerKeys, selectedModel]
  );

  const handleReset = useCallback(() => {
    setMessages([createSystemMessage()]);
    setStatus("Conversation reset.");
    setError(null);
  }, []);

  const handleKeyChange = useCallback((providerId: string, key: string) => {
    setProviderKeys((prev) => ({
      ...prev,
      [providerId]: key
    }));
  }, []);

  const providerMap: ProviderMap = useMemo(() => {
    const map: ProviderMap = {};
    providerConfigs.forEach((provider) => {
      map[provider.id] = provider;
    });
    return map;
  }, [providerConfigs]);

  return (
    <>
      <section className="control-panel">
        <article className="control-card">
          <label>
            Provider
            <span className="pill">
              {messages.filter((msg) => msg.role !== "system").length} turns
            </span>
          </label>
          <select
            value={selectedProvider}
            onChange={(event) => setSelectedProvider(event.target.value)}
          >
            {providerConfigs.map((provider) => {
              const data = providersById[provider.id];
              const hasServerKey = provider.hasServerKey;
              const hasClientKey = Boolean(providerKeys[provider.id]);
              const statusLabel = hasServerKey
                ? "server"
                : hasClientKey
                  ? "local"
                  : "missing";
              return (
                <option key={provider.id} value={provider.id}>
                  {data?.label ?? provider.label} · key:{statusLabel}
                </option>
              );
            })}
          </select>
        </article>

        <article className="control-card">
          <label htmlFor="model">Model</label>
          <select
            id="model"
            value={selectedModel}
            onChange={(event) => setSelectedModel(event.target.value)}
            disabled={!activeProvider}
          >
            {activeProvider?.models.map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
          <p className="small">
            Model choices come from curated defaults. Update{" "}
            <code>lib/providers.ts</code> to add more.
          </p>
        </article>

        <article className="control-card">
          <label htmlFor="apiKey">
            API Key
            <span className="pill">
              {activeProvider?.hasServerKey ? "server" : "local storage"}
            </span>
          </label>
          <input
            id="apiKey"
            type="password"
            placeholder={
              activeProvider?.hasServerKey
                ? "Key injected via environment"
                : "Paste secret key (stored locally)"
            }
            value={
              activeProvider?.hasServerKey
                ? "••••••••••••••••"
                : providerKeys[selectedProvider] ?? ""
            }
            onChange={(event) =>
              handleKeyChange(selectedProvider, event.target.value)
            }
            disabled={Boolean(activeProvider?.hasServerKey)}
          />
          {!activeProvider?.hasServerKey ? (
            <p className="small">
              Stored only in your browser. Delete to remove. Requests post the
              key over HTTPS directly to your deployment.
            </p>
          ) : (
            <p className="small">
              Managed via environment variable {activeProvider.envKey}.
            </p>
          )}
        </article>

        <article className="control-card">
          <label>Session</label>
          <button type="button" onClick={handleReset} disabled={isLoading}>
            Reset Conversation
          </button>
          <p className="small">
            Clear turns and restart with the default system instruction.
          </p>
        </article>
      </section>

      <section className="chat-pane">
        <div className="messages">
          {messages.length === 0 ? (
            <div className="empty-state">
              <h3>Ready when you are</h3>
              <p>
                Connect your preferred provider and start orchestrating prompts
                in your unified workspace.
              </p>
            </div>
          ) : (
            messages.map((message) => (
              <article
                key={message.id}
                className={`message ${message.role}`}
                aria-live="polite"
              >
                <strong style={{ display: "block", marginBottom: 6 }}>
                  {message.role.toUpperCase()}
                </strong>
                {message.content}
              </article>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>
        <form className="composer" onSubmit={handleSubmit}>
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask anything, or paste instructions to send to the selected provider…"
          />
          <button type="submit" disabled={!activeProvider || isLoading}>
            {isLoading ? "Thinking…" : "Send"}
          </button>
        </form>
      </section>
      <div className="status-bar">
        <span>{status}</span>
        <span>
          Workspace state stored locally · Update providers via{" "}
          <code>lib/providers.ts</code>
        </span>
      </div>
      {error ? <div className="error-banner">{error}</div> : null}
      {activeProvider && (
        <div className="status-bar" style={{ marginTop: 8 }}>
          <span className="pill">
            {providerMap[activeProvider.id]?.label ?? activeProvider.label} ·{" "}
            {selectedModel}
          </span>
          <span>
            Missing models? Adjust <code>lib/providers.ts</code> and redeploy.
          </span>
        </div>
      )}
    </>
  );
}
