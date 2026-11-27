import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
// @if tanstack-query
import { Providers } from "./providers.tsx";
// @endif

const container = document.getElementById("root");
if (!container) throw new Error("Root element #root not found");

createRoot(container).render(
  <StrictMode>
    // @if tanstack-query
    <Providers>
      <App />
    </Providers>
    // @endif
    // @if-not tanstack-query
    <App />
    // @endif
  </StrictMode>,
);
