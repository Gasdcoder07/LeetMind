import { useEffect, useState } from "react";
import { send } from "@/lib/messages";
import { hasOrigins, requestOrigins } from "@/lib/permissions";
import { pairingToken } from "@/lib/token";

type Check = { kind: "idle" } | { kind: "checking" } | { kind: "ok" } | { kind: "error"; message: string };

/** Opciones: pegar el token de emparejamiento y comprobarlo contra la app. */
export function Options() {
  const [token, setToken] = useState("");
  const [check, setCheck] = useState<Check>({ kind: "idle" });
  const [granted, setGranted] = useState<boolean | null>(null);

  useEffect(() => {
    pairingToken.getValue().then(setToken);
    hasOrigins().then(setGranted);
  }, []);

  async function save() {
    const value = token.trim();
    setToken(value);
    setCheck({ kind: "checking" });
    const res = await send({ type: "checkToken", token: value });
    if (res.ok) {
      await pairingToken.setValue(value);
      setCheck({ kind: "ok" });
    } else {
      setCheck({ kind: "error", message: res.error.message });
    }
  }

  return (
    <main style={{ maxWidth: 520, padding: 20 }}>
      <h1>LeetMinder · Opciones</h1>
      <p className="muted">
        Abre LeetMinder, ve a Ajustes → Extensión del navegador, copia el token y pégalo aquí.
      </p>

      {granted === false && (
        <section style={{ border: "1px solid var(--err)", borderRadius: 8, padding: 12, margin: "12px 0" }}>
          <p className="err" style={{ marginTop: 0 }}>
            La extensión no tiene permiso para leetcode.com, así que el botón no aparecerá en los problemas.
          </p>
          <button className="primary" onClick={() => requestOrigins().then(setGranted)}>
            Permitir acceso a leetcode.com
          </button>
        </section>
      )}
      {granted === true && <p className="ok">✓ Acceso a leetcode.com concedido.</p>}

      <label htmlFor="token">Token de emparejamiento</label>
      <input
        id="token"
        className="mono"
        type="password"
        autoComplete="off"
        value={token}
        onChange={(e) => {
          setToken(e.target.value);
          setCheck({ kind: "idle" });
        }}
      />

      <div className="row">
        <button className="primary" disabled={!token.trim() || check.kind === "checking"} onClick={save}>
          Guardar y probar
        </button>
      </div>

      {check.kind === "checking" && <p className="muted">Comprobando con la app…</p>}
      {check.kind === "ok" && <p className="ok">✓ Conectado con LeetMinder. Token guardado.</p>}
      {check.kind === "error" && <p className="err">{check.message}</p>}
    </main>
  );
}
