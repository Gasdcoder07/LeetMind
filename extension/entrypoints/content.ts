import { defineContentScript } from "wxt/utils/define-content-script";
import { parseSlug } from "@/lib/slug";
import { send } from "@/lib/messages";
import { STATUS_LABEL } from "@/lib/labels";
import { deepLinkUrl } from "@/lib/deeplink";

/**
 * Botón flotante «Agregar a LeetMinder» en las páginas de problemas (RF2).
 * LeetCode es una SPA: el script corre en todo leetcode.com y el botón solo aparece
 * cuando la URL es de un problema.
 */
export default defineContentScript({
  matches: ["*://leetcode.com/*"],
  main(ctx) {
    const host = document.createElement("leetminder-button");
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.innerHTML = `
      <style>
        button {
          position: fixed; right: 20px; bottom: 20px; z-index: 2147483647;
          font: 600 13px/1 system-ui, sans-serif; padding: 10px 14px;
          border-radius: 999px; border: 1px solid #0003; cursor: pointer;
          background: #ffa116; color: #1a1a1a; box-shadow: 0 2px 10px #0004;
        }
        button[data-state="saved"] { background: #2cbb5d; color: #fff; }
        button[data-state="error"] { background: #ef4743; color: #fff; }
        button:disabled { cursor: default; opacity: .9; }
      </style>
      <button type="button"></button>`;
    const button = shadow.querySelector("button")!;

    let slug: string | null = null;
    /** Acción al pulsar, según el estado actual. */
    let onClick: (() => void) | null = null;

    function show(text: string, state: "idle" | "saved" | "error" | "busy", action: (() => void) | null) {
      button.textContent = text;
      button.dataset.state = state;
      button.disabled = action === null;
      onClick = action;
    }

    button.addEventListener("click", () => onClick?.());

    async function add(current: string) {
      show("Agregando…", "busy", null);
      const res = await send({ type: "add", input: { input: current, priority: 1 } });
      if (slug !== current) return; // El usuario cambió de problema mientras tanto.
      if (res.ok) {
        show("✓ Agregado a LeetMinder", "saved", null);
      } else if (res.error.kind === "duplicate") {
        show("✓ Ya en tu lista", "saved", null);
      } else {
        failed(res.error.kind, res.error.message, current);
      }
    }

    function failed(kind: string, message: string, current: string) {
      button.title = message;
      if (kind === "no_token" || kind === "unauthorized") {
        show("LeetMinder: configura el token", "error", () => send({ type: "openOptions" }));
      } else if (kind === "offline") {
        show("LeetMinder no está abierta · abrir y agregar", "error", () => openApp(current));
      } else {
        show("LeetMinder: error · reintentar", "error", () => refresh(current));
      }
    }

    /** Abre la app con el deep link (agrega el problema al arrancar) y espera a que responda. */
    async function openApp(current: string) {
      const url = deepLinkUrl({ input: current, priority: 1 });
      if (!url) return;
      button.title = "";
      show("Abriendo LeetMinder…", "busy", null);
      location.href = url; // El navegador pide confirmación para abrir la app.
      for (let i = 0; i < 15; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        if (slug !== current) return;
        const res = await send({ type: "lookup", slug: current });
        if (slug !== current) return;
        if (res.ok && res.data.exists) return refresh(current);
      }
      show("LeetMinder no respondió · reintentar", "error", () => refresh(current));
    }

    async function refresh(current: string) {
      button.title = "";
      show("LeetMinder…", "busy", null);
      const res = await send({ type: "lookup", slug: current });
      if (slug !== current) return;
      if (!res.ok) return failed(res.error.kind, res.error.message, current);
      if (res.data.exists) {
        const status = res.data.status ? STATUS_LABEL[res.data.status] : "";
        show(`✓ Ya en tu lista${status ? ` · ${status}` : ""}`, "saved", null);
      } else {
        show("+ Agregar a LeetMinder", "idle", () => add(current));
      }
    }

    function sync() {
      const next = location.pathname.startsWith("/problems/") ? parseSlug(location.href) : null;
      if (next === slug) return;
      slug = next;
      if (!next) {
        host.remove();
        return;
      }
      if (!host.isConnected) document.documentElement.append(host);
      refresh(next);
    }

    sync();
    ctx.addEventListener(window, "wxt:locationchange", sync);
  },
});
