import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type { ApiError, Lookup } from "@/lib/api";
import { PRIORITIES, STATUS_LABEL } from "@/lib/labels";
import { send } from "@/lib/messages";
import { hasOrigins } from "@/lib/permissions";
import { parseSlug } from "@/lib/slug";
import { deepLinkUrl } from "@/lib/deeplink";

type State =
  | { kind: "loading" }
  | { kind: "ready"; lookup: Lookup | null }
  | { kind: "saved"; title: string }
  | { kind: "opening" }
  | { kind: "error"; error: ApiError };

/** Popup de la barra: agrega el problema de la pestaña actual (o uno escrito) con prioridad y nota. */
export function Popup() {
  const [input, setInput] = useState("");
  const [priority, setPriority] = useState(1);
  const [note, setNote] = useState("");
  const [state, setState] = useState<State>({ kind: "loading" });
  const [granted, setGranted] = useState(true);
  const slug = parseSlug(input);

  useEffect(() => {
    hasOrigins().then(setGranted);
  }, []);

  // Rellena con la URL de la pestaña si es un problema de LeetCode.
  useEffect(() => {
    browser.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      const url = tab?.url ?? "";
      if (url.includes("leetcode.com/problems/") && parseSlug(url)) setInput(url);
      else setState({ kind: "ready", lookup: null });
    });
  }, []);

  // Al cambiar el slug, consulta si ya está en la lista.
  useEffect(() => {
    if (!slug) return;
    let active = true;
    setState({ kind: "loading" });
    send({ type: "lookup", slug }).then((res) => {
      if (!active) return;
      setState(res.ok ? { kind: "ready", lookup: res.data } : { kind: "error", error: res.error });
    });
    return () => {
      active = false;
    };
  }, [slug]);

  async function add() {
    if (!slug) return;
    setState({ kind: "loading" });
    const res = await send({ type: "add", input: { input: slug, priority, note: note.trim() || undefined } });
    if (res.ok) setState({ kind: "saved", title: res.data.title ?? slug });
    else if (res.error.kind === "duplicate") setState({ kind: "ready", lookup: { exists: true, status: null } });
    else setState({ kind: "error", error: res.error });
  }

  /** App cerrada: la abre con el deep link, que agrega el problema al arrancar. */
  async function openApp() {
    const url = slug && deepLinkUrl({ input: slug, priority, note });
    if (!url) return;
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    // Un esquema externo no navega la pestaña: el navegador solo pide abrir la app.
    if (tab?.id !== undefined) await browser.tabs.update(tab.id, { url });
    else await browser.tabs.create({ url });
    setState({ kind: "opening" });
  }

  const offline = !!slug && state.kind === "error" && state.error.kind === "offline";
  const exists = state.kind === "ready" && state.lookup?.exists;
  const canAdd = !!slug && state.kind === "ready" && !exists;

  return (
    <main style={{ width: 300, padding: 14 }}>
      <h1>LeetMinder</h1>

      <label htmlFor="input">Problema</label>
      <input
        id="input"
        value={input}
        placeholder="URL de LeetCode o slug"
        onChange={(e) => setInput(e.target.value)}
      />
      {input && !slug && <p className="err">No reconozco esa URL. Usa leetcode.com/problems/&lt;slug&gt;/ o el slug.</p>}

      <label htmlFor="priority">Prioridad</label>
      <select id="priority" value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
        {PRIORITIES.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>

      <label htmlFor="note">Nota (opcional)</label>
      <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} />

      <StatusLine state={state} />
      {!granted && <p className="err">Falta el permiso para leetcode.com: concédelo en Opciones.</p>}

      <div className="row">
        {offline ? (
          <button className="primary" onClick={openApp}>
            Abrir LeetMinder y agregar
          </button>
        ) : (
          <button className="primary" disabled={!canAdd} onClick={add}>
            Agregar
          </button>
        )}
        <button onClick={() => browser.runtime.openOptionsPage()}>Opciones</button>
      </div>
    </main>
  );
}

function StatusLine({ state }: { state: State }) {
  switch (state.kind) {
    case "loading":
      return <p className="muted">Consultando la app…</p>;
    case "opening":
      return <p className="muted">Abriendo LeetMinder… el problema se agregará al arrancar.</p>;
    case "saved":
      return <p className="ok">✓ «{state.title}» agregado.</p>;
    case "error":
      return <p className="err">{state.error.message}</p>;
    case "ready": {
      const l = state.lookup;
      if (!l?.exists) return null;
      return <p className="ok">✓ Ya en tu lista{l.status ? ` · ${STATUS_LABEL[l.status]}` : ""}.</p>;
    }
  }
}
