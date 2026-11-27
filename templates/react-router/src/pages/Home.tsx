import { useState } from "react";

export default function Home() {
  const [count, setCount] = useState(0);

  return (
    <section>
      <h2>Home</h2>
      <p className="muted">
        Edit <code>src/pages/Home.tsx</code> and save to reload.
      </p>
      <button type="button" onClick={() => setCount((value) => value + 1)}>
        count is {count}
      </button>
      // @if tailwind
      <p className="mt-4 rounded-lg bg-slate-900 px-3 py-2 text-sm text-slate-100">
        Tailwind CSS is wired up.
      </p>
      // @endif
      // @if vitest
      <TestNote />
      // @endif
    </section>
  );
}

// @if vitest
function TestNote() {
  return <p className="muted">Tests run with Vitest and Testing Library.</p>;
}
// @endif
