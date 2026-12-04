import { defineConfig } from "wxt";

// Extensión de LeetMinder (Fase 3, RF2). Un solo código para Chrome y Firefox (MV3).
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: ({ browser }) => ({
    name: "LeetMinder",
    description: "Guarda problemas de LeetCode en tu lista de LeetMinder con un clic.",
    permissions: ["storage", "activeTab"],
    // leetcode.com para el botón y la API local de la app (server.rs). Mismo valor que `lib/permissions.ts`.
    host_permissions: ["*://leetcode.com/*", "http://127.0.0.1:27412/*"],
    // Explícito: Zen no muestra el ícono del botón si solo está en `icons`.
    action: {
      default_title: "LeetMinder",
      default_icon: { 16: "icon/16.png", 32: "icon/32.png", 48: "icon/48.png" },
    },
    // Firefox necesita un id fijo para que `storage` funcione también como complemento temporal.
    ...(browser === "firefox" && {
      browser_specific_settings: {
        gecko: { id: "extension@leetminder.app", strict_min_version: "115.0" },
      },
    }),
  }),
});
