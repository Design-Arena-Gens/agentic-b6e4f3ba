import { NextRequest, NextResponse } from "next/server";
import { getProvider } from "@/lib/providers";
import type { ChatCompletionResponse, ChatRequestBody } from "@/lib/types";

const DEFAULT_TEMPERATURE = 0.6;
const OPENAI_ENDPOINT = "https://api.openai.com/v1/chat/completions";
const ANTHROPIC_ENDPOINT = "https://api.anthropic.com/v1/messages";
const GOOGLE_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta";

type ErrorPayload = {
  error: string;
};

function formatError(message: string, status = 400): NextResponse<ErrorPayload> {
  return NextResponse.json({ error: message }, { status });
}

function normalizeMessages(messages: ChatRequestBody["messages"]) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return [];
  }
  return messages.map((message) => ({
    role: message.role,
    content: String(message.content ?? "")
  }));
}

async function callOpenAI(
  body: ChatRequestBody,
  apiKey: string
): Promise<ChatCompletionResponse> {
  const response = await fetch(OPENAI_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: body.model,
      temperature: body.temperature ?? DEFAULT_TEMPERATURE,
      messages: body.messages
    })
  });

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ||
        `OpenAI request failed with status ${response.status}`
    );
  }

  const choice = payload?.choices?.[0];
  const message = choice?.message?.content;

  if (!message) {
    throw new Error("OpenAI response missing message content.");
  }

  return {
    message,
    finishReason: choice?.finish_reason ?? "unknown"
  };
}

function splitMessagesForAnthropic(messages: ChatRequestBody["messages"]) {
  let systemPrompt: string | undefined;
  const chatMessages: Array<{ role: "user" | "assistant"; content: string }> =
    [];

  messages.forEach((message) => {
    if (message.role === "system") {
      systemPrompt = systemPrompt
        ? `${systemPrompt}\n\n${message.content}`
        : message.content;
      return;
    }
    if (message.role === "user") {
      chatMessages.push({ role: "user", content: message.content });
    } else if (message.role === "assistant") {
      chatMessages.push({ role: "assistant", content: message.content });
    }
  });

  return { systemPrompt, chatMessages };
}

async function callAnthropic(
  body: ChatRequestBody,
  apiKey: string
): Promise<ChatCompletionResponse> {
  const { systemPrompt, chatMessages } = splitMessagesForAnthropic(
    body.messages
  );

  const response = await fetch(ANTHROPIC_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: body.model,
      system: systemPrompt,
      temperature: body.temperature ?? DEFAULT_TEMPERATURE,
      max_tokens: 1024,
      messages: chatMessages.map((message) => ({
        role: message.role,
        content: [{ type: "text", text: message.content }]
      }))
    })
  });

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ||
        `Anthropic request failed with status ${response.status}`
    );
  }

  const text =
    payload?.content
      ?.map((item: { text?: string }) => item?.text)
      .filter(Boolean)
      .join("\n")
      ?.trim() ?? "";

  if (!text) {
    throw new Error("Anthropic response missing text content.");
  }

  return {
    message: text,
    finishReason: payload?.stop_reason ?? "unknown"
  };
}

function toGeminiContents(messages: ChatRequestBody["messages"]) {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }]
  }));
}

async function callGoogle(
  body: ChatRequestBody,
  apiKey: string
): Promise<ChatCompletionResponse> {
  const url = `${GOOGLE_ENDPOINT}/models/${encodeURIComponent(
    body.model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      contents: toGeminiContents(body.messages),
      generationConfig: {
        temperature: body.temperature ?? DEFAULT_TEMPERATURE
      }
    })
  });

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ||
        `Google request failed with status ${response.status}`
    );
  }

  const text =
    payload?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => part?.text)
      .filter(Boolean)
      .join("\n")
      ?.trim() ?? "";

  if (!text) {
    throw new Error("Google Gemini response missing text content.");
  }

  return {
    message: text,
    finishReason: payload?.candidates?.[0]?.finishReason ?? "unknown"
  };
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const parsed = (await request.json()) as ChatRequestBody;

    if (!parsed?.provider) {
      return formatError("Provider is required.");
    }

    const provider = getProvider(parsed.provider);

    if (!provider) {
      return formatError(`Unknown provider: ${parsed.provider}`);
    }

    if (!parsed.model) {
      return formatError("Model is required.");
    }

    if (!Array.isArray(parsed.messages) || parsed.messages.length === 0) {
      return formatError("At least one message is required.");
    }

    parsed.messages = normalizeMessages(parsed.messages);

    const apiKey =
      parsed.apiKey?.trim() || process.env[provider.envKey] || undefined;

    if (!apiKey) {
      return formatError(
        `No API key supplied for ${provider.label}. Provide ${provider.envKey} in the server environment or include apiKey in the request body.`,
        401
      );
    }

    let result: ChatCompletionResponse;

    switch (provider.id) {
      case "openai":
        result = await callOpenAI(parsed, apiKey);
        break;
      case "anthropic":
        result = await callAnthropic(parsed, apiKey);
        break;
      case "google":
        result = await callGoogle(parsed, apiKey);
        break;
      default:
        return formatError(`Provider not implemented: ${provider.id}`);
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("[chat-route]", error);
    const message =
      error instanceof Error ? error.message : "Unknown server error.";
    return formatError(message, 500);
  }
}
