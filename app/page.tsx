import ChatClient from "@/components/ChatClient";

export default function Home(): JSX.Element {
  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <h1>Agentic Workspace</h1>
          <p className="subtitle">
            Plug in your provider keys and orchestrate conversations with top AI
            APIs from a single cockpit.
          </p>
        </div>
      </header>
      <ChatClient />
    </main>
  );
}
