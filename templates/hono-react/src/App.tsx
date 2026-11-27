import { useEffect, useState } from "react";

interface Greeting {
  message: string;
}

export default function App() {
  const [greeting, setGreeting] = useState("Calling the API…");
  const [count, setCount] = useState(0);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/hello")
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)),
      )
      .then((data) => {
        if (!cancelled) setGreeting((data as Greeting).message);
      })
      .catch(() => {
        if (!cancelled) setGreeting("API unavailable");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="app">
      <h1>__PROJECT_TITLE__</h1>
      <p className="muted">React + Hono on Cloudflare Workers</p>

      <p className="badge">{greeting}</p>

      <button type="button" onClick={() => setCount((value) => value + 1)}>
        count is {count}
      </button>

      <p className="muted">
        API routes live in <code>worker/index.ts</code>, the client in <code>src/</code>.
      </p>
      // @if tailwind
      <p className="mt-4 rounded-lg bg-slate-900 px-3 py-2 text-sm text-slate-100">
        Tailwind CSS is wired up.
      </p>
      // @endif
    </main>
  );
}
