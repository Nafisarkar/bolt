// @if vitest
/// <reference types="vitest/config" />
// @endif
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
// @if tailwind
import tailwindcss from "@tailwindcss/vite";
// @endif

export default defineConfig({
  plugins: [
    react(),
    // @if tailwind
    tailwindcss(),
    // @endif
    cloudflare(),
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
