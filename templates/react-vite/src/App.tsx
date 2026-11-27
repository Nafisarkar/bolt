import { useState } from "react";

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main className="app">
      <h1>__PROJECT_TITLE__</h1>
      <p className="muted">React 19 · Vite 8 · TypeScript</p>

      <button type="button" onClick={() => setCount((value) => value + 1)}>
        count is {count}
      </button>

      <p className="muted">
        Edit <code>src/App.tsx</code> and save to reload.
      </p>
      // @if tailwind
      <p className="mt-4 rounded-lg bg-slate-900 px-3 py-2 text-sm text-slate-100">
        Tailwind CSS is wired up.
      </p>
      // @endif
    </main>
  );
}
