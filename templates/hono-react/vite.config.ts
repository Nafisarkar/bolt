import { cloudflare } from "@cloudflare/vite-plugin";
// @if tailwind
import tailwindcss from "@tailwindcss/vite";
// @endif
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// @if tailwind
const plugins = [react(), tailwindcss(), cloudflare()];
// @endif
// @if-not tailwind
const plugins = [react(), cloudflare()];
// @endif

export default defineConfig({
  plugins,
  server: { port: __PORT__ },
});
