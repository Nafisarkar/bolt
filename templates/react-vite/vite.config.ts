// @if vitest
/// <reference types="vitest/config" />
// @endif
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// @if tailwind
import tailwindcss from "@tailwindcss/vite";
// @endif

export default defineConfig({
  plugins: [
    react(),
    // @if tailwind
    tailwindcss(),
    // @endif
  ],
  server: {
    port: __PORT__,
  },
  // @if vitest
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
  // @endif
});
