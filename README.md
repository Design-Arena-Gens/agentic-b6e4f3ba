# Agentic Workspace

A Next.js 14 application that lets you plug in API keys for OpenAI, Anthropic Claude, or Google Gemini and talk to them from a single cockpit. The server-side routes keep non-public API keys private while the UI stores any browser-provided secrets locally.

## Getting Started

```bash
npm install
npm run dev
```

Visit `http://localhost:3000` once the dev server boots.

### Environment Variables

Copy `.env.local.example` to `.env.local` and fill in the providers you want managed on the server:

```
OPENAI_API_KEY="sk-..."
ANTHROPIC_API_KEY="sk-ant-..."
GOOGLE_API_KEY="AIza..."
```

Any blank keys can still be pasted into the UI; they are stored only inside your browser’s `localStorage`.

## Features

- Unified chat interface across OpenAI, Anthropic, and Gemini
- Server-side API routing to keep secrets off the client bundle
- Local storage of browser-supplied keys so you can mix server and client credentials
- Provider catalog is editable via `lib/providers.ts`
- Opinionated system prompt and conversation reset control for fast iteration

## Deploying

1. Ensure the app builds cleanly:
   ```bash
   npm run build
   ```
2. Set the same API key environment variables on your hosting provider (e.g., Vercel).
3. Deploy with `vercel deploy --prod --name agentic-b6e4f3ba`.

## Notes

- The API routes proxy your request to the selected provider and return a single completion message (streaming can be added later).
- Gemini expects the conversation history in the user/model role format, while Anthropic separates system prompts; both conversions happen server-side.
- To add more tools or models, extend the catalog in `lib/providers.ts` and adjust the switch statement in `app/api/chat/route.ts`.
