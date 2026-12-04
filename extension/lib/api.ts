/**
 * Cliente de la API local de la app (`src-tauri/src/server.rs`).
 * Solo se usa desde el service worker de fondo: su origen es `chrome-extension://`
 * o `moz-extension://`, los únicos que acepta el CORS de la app.
 */

export const API_URL = "http://127.0.0.1:27412";

export type Status = "todo" | "solved" | "archived";

export interface Lookup {
  exists: boolean;
  status: Status | null;
}

/** Lo justo del `Problem` que devuelve `POST /problems`. */
export interface AddedProblem {
  slug: string;
  title: string | null;
  difficulty: string | null;
  metadataOk: boolean;
}

export interface AddInput {
  /** URL de LeetCode o slug. */
  input: string;
  /** 0 baja, 1 media, 2 alta. */
  priority: number;
  note?: string;
}

/**
 * `offline`: la app no responde (cerrada o puerto ocupado).
 * `no_token`: la extensión aún no está emparejada.
 * El resto son los `kind` de `AppError` en Rust.
 */
export interface ApiError {
  kind: "offline" | "no_token" | "unauthorized" | "duplicate" | "invalid" | "other";
  message: string;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

const OFFLINE: ApiError = {
  kind: "offline",
  message: "LeetMinder no está abierta. Ábrela y vuelve a intentarlo.",
};
const NO_TOKEN: ApiError = {
  kind: "no_token",
  message: "Falta el token. Cópialo desde Ajustes en la app y pégalo en las opciones de la extensión.",
};

type Fetch = typeof fetch;

async function request<T>(fetchImpl: Fetch, path: string, init?: RequestInit): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetchImpl(API_URL + path, { ...init, signal: AbortSignal.timeout(20_000) });
  } catch {
    return { ok: false, error: OFFLINE };
  }
  if (res.status === 204) return { ok: true, data: undefined as T };

  const body = await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: body as T };

  const kind = typeof body?.kind === "string" ? body.kind : "";
  const known = ["unauthorized", "duplicate", "invalid"].includes(kind);
  return {
    ok: false,
    error: {
      kind: known ? (kind as ApiError["kind"]) : "other",
      message: typeof body?.message === "string" ? body.message : `La app respondió ${res.status}.`,
    },
  };
}

function auth(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token.trim()}` };
}

export function createApi(fetchImpl: Fetch = fetch) {
  return {
    health: () => request<{ ok: boolean; version: string }>(fetchImpl, "/health"),

    lookup: (slug: string) => request<Lookup>(fetchImpl, `/problems/${encodeURIComponent(slug)}`),

    /** Comprueba el token sin agregar nada (`GET /pairing`). */
    checkToken: (token: string) => {
      if (!token.trim()) return Promise.resolve<ApiResult<void>>({ ok: false, error: NO_TOKEN });
      return request<void>(fetchImpl, "/pairing", { headers: auth(token) });
    },

    add: (token: string, input: AddInput) => {
      if (!token.trim()) return Promise.resolve<ApiResult<AddedProblem>>({ ok: false, error: NO_TOKEN });
      return request<AddedProblem>(fetchImpl, "/problems", {
        method: "POST",
        headers: { ...auth(token), "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
    },
  };
}
