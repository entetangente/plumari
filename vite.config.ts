import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react(), tailwind()],
  resolve: {
    alias: [
      // The tools come from the web app. The two things they need from Next.js are replaced here.
      { find: "next/link", replacement: at("./src/shims/next-link.tsx") },
      { find: "next/navigation", replacement: at("./src/shims/next-navigation.ts") },
      { find: /^@\//, replacement: at("./web/") },
      { find: /^~\//, replacement: at("./src/") },
    ],
  },
  define: { "process.env.NODE_ENV": JSON.stringify(process.env.NODE_ENV ?? "production") },
  clearScreen: false,
  server: { port: 1430, strictPort: true, host: "127.0.0.1", watch: { ignored: ["**/src-tauri/**"] } },
  worker: { format: "es" },
  build: { target: "safari17", chunkSizeWarningLimit: 1500, rollupOptions: { input: { main: at("./index.html"), quick: at("./quick.html") } } },
});
