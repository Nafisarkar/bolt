// @if shadcn
import { fileURLToPath, URL } from "node:url";
// @endif
// @if tailwind
import tailwindcss from "@tailwindcss/vite";
// @endif
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// @if tailwind
const plugins = [react(), tailwindcss()];
// @endif
// @if-not tailwind
const plugins = [react()];
// @endif

export default defineConfig({
  plugins,
  // @if shadcn
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // @endif
  server: { port: __PORT__ },
});
