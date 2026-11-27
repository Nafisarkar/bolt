import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
// @if tanstack-query
import { Providers } from "./providers.tsx";
// @endif
import { router } from "./router.tsx";

const container = document.getElementById("root");
if (!container) throw new Error("Root element #root not found");

createRoot(container).render(
  <StrictMode>
    // @if tanstack-query
    <Providers>
      <RouterProvider router={router} />
    </Providers>
    // @endif
    // @if-not tanstack-query
    <RouterProvider router={router} />
    // @endif
  </StrictMode>,
);
