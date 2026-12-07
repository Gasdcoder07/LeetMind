/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import process from "node:process";

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  // Solo escanear la app: si Vite recorre los HTML de `extension/`, pre-empaqueta
  // `react-dom` desde `extension/node_modules` y quedan dos copias de React.
  optimizeDeps: { entries: ["index.html"] },
  // Opciones para `tauri dev` / `tauri build`
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**", "**/extension/**"] },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    // La extensión tiene sus propios tests (`cd extension && npm test`).
    exclude: [...configDefaults.exclude, "extension/**"],
  },
}));
