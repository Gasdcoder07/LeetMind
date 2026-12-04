import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { createApi } from "@/lib/api";
import type { Message } from "@/lib/messages";
import { hasOrigins } from "@/lib/permissions";
import { pairingToken } from "@/lib/token";

// Único punto que habla con la API local de la app.
export default defineBackground(() => {
  const api = createApi();

  async function handle(msg: Message) {
    switch (msg.type) {
      case "lookup":
        return api.lookup(msg.slug);
      case "add":
        return api.add(await pairingToken.getValue(), msg.input);
      case "checkToken":
        return api.checkToken(msg.token);
      case "openOptions":
        return browser.runtime.openOptionsPage();
    }
  }

  // Al instalar, abre las opciones si falta el token o el permiso de sitios (Firefox/Zen).
  browser.runtime.onInstalled.addListener(async ({ reason }) => {
    if (reason !== "install") return;
    if (!(await hasOrigins()) || !(await pairingToken.getValue())) {
      await browser.runtime.openOptionsPage();
    }
  });

  // Devolver una promesa basta en Firefox y en Chrome (MV3, vía el polyfill de WXT).
  browser.runtime.onMessage.addListener((msg) => handle(msg as Message));
});
