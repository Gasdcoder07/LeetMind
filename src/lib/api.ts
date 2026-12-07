import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { AddProblemInput, ImportSummary, PairingInfo, Problem, ProblemFilter, ProblemPatch, Settings, SyncStatus, Tag } from "./types";
import { backupFileName, problemUrl } from "./format";

// --- wrappers de invoke() ---

export const api = {
  listProblems: (filter: ProblemFilter) => invoke<Problem[]>("list_problems", { filter }),
  listTags: () => invoke<Tag[]>("list_tags"),
  addProblem: (input: AddProblemInput) => invoke<Problem>("add_problem", { input }),
  updateProblem: (id: number, patch: ProblemPatch) => invoke<Problem>("update_problem", { id, patch }),
  deleteProblem: (id: number) => invoke<void>("delete_problem", { id }),
  retryMetadata: () => invoke<number>("retry_metadata"),
  getSettings: () => invoke<Settings>("get_settings"),
  updateSettings: (settings: Settings) => invoke<Settings>("update_settings", { settings }),
  syncNow: () => invoke<number>("sync_now"),
  getSyncStatus: () => invoke<SyncStatus>("get_sync_status"),
  getPairingInfo: () => invoke<PairingInfo>("get_pairing_info"),
  regenerateToken: () => invoke<PairingInfo>("regenerate_token"),
  exportJson: (path: string) => invoke<number>("export_json", { path }),
  importJson: (path: string) => invoke<ImportSummary>("import_json", { path }),
  openProblem: (slug: string) => openUrl(problemUrl(slug)),
};

// --- hooks de TanStack Query ---

const keys = {
  problems: ["problems"] as const,
  tags: ["tags"] as const,
  settings: ["settings"] as const,
  syncStatus: ["syncStatus"] as const,
  pairing: ["pairing"] as const,
};

// --- borrados diferidos (se pueden deshacer durante unos segundos) ---

interface PendingDelete {
  slug: string;
  timer: ReturnType<typeof setTimeout>;
  toastId?: string | number;
  commit: () => Promise<void>;
}

const pendingDeletes = new Map<number, PendingDelete>();
const pendingListeners = new Set<() => void>();
let pendingSnapshot: ReadonlySet<number> = new Set();

function pendingChanged() {
  pendingSnapshot = new Set(pendingDeletes.keys());
  pendingListeners.forEach((l) => l());
}

/** Ids borrados en la UI cuyo borrado aún no se ha enviado al backend. */
export function usePendingDeletes(): ReadonlySet<number> {
  return useSyncExternalStore(
    (l) => {
      pendingListeners.add(l);
      return () => pendingListeners.delete(l);
    },
    () => pendingSnapshot,
  );
}

/** Quita un problema de todas las listas cacheadas. */
function removeFromCache(qc: QueryClient, id: number) {
  qc.setQueriesData<Problem[]>({ queryKey: keys.problems }, (old) => old?.filter((p) => p.id !== id));
}

/**
 * Oculta el problema ya (listas y contadores) y lo borra de verdad pasados `delayMs`,
 * salvo que antes se llame a `cancelDelete`.
 */
export function useScheduleDelete() {
  const qc = useQueryClient();
  return (p: Problem, delayMs: number, onError: (e: unknown) => void) => {
    const commit = async () => {
      const entry = pendingDeletes.get(p.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      try {
        await api.deleteProblem(p.id);
        removeFromCache(qc, p.id);
      } catch (e) {
        onError(e);
      } finally {
        pendingDeletes.delete(p.id);
        pendingChanged();
        qc.invalidateQueries({ queryKey: keys.problems });
        qc.invalidateQueries({ queryKey: keys.tags });
      }
    };
    pendingDeletes.set(p.id, { slug: p.slug, timer: setTimeout(commit, delayMs), commit });
    pendingChanged();
  };
}

export function setPendingDeleteToast(id: number, toastId: string | number) {
  const entry = pendingDeletes.get(id);
  if (entry) entry.toastId = toastId;
}

/** Deshace un borrado pendiente. Devuelve false si ya se había enviado. */
export function cancelDelete(id: number): boolean {
  const entry = pendingDeletes.get(id);
  if (!entry) return false;
  clearTimeout(entry.timer);
  pendingDeletes.delete(id);
  pendingChanged();
  return true;
}

/** Ejecuta ya los borrados pendientes (todos, o solo los que cumplan `match`). */
export function flushDeletes(match: (slug: string) => boolean = () => true): Promise<void> {
  const entries = [...pendingDeletes.values()].filter((e) => match(e.slug));
  for (const e of entries) if (e.toastId !== undefined) toast.dismiss(e.toastId);
  return Promise.all(entries.map((e) => e.commit())).then(() => {});
}

/** ¿La entrada del usuario (URL o slug) apunta a este slug? */
function inputMatchesSlug(input: string, slug: string): boolean {
  const s = input.trim().toLowerCase();
  if (s === slug) return true;
  const i = s.indexOf(`/problems/${slug}`);
  if (i < 0) return false;
  const next = s[i + `/problems/${slug}`.length];
  return next === undefined || "/?#".includes(next);
}

export function useProblems(filter: ProblemFilter) {
  const pending = usePendingDeletes();
  const query = useQuery({
    queryKey: [...keys.problems, filter],
    queryFn: () => api.listProblems(filter),
    placeholderData: (prev) => prev,
  });
  const data = useMemo(
    () => (query.data && pending.size > 0 ? query.data.filter((p) => !pending.has(p.id)) : query.data),
    [query.data, pending],
  );
  return { ...query, data };
}

export function useTags() {
  return useQuery({ queryKey: keys.tags, queryFn: api.listTags });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.problems });
    qc.invalidateQueries({ queryKey: keys.tags });
  };
}

/** Refresca la UI cuando Rust emite `problems-changed` (extensión, sync, reintentos). */
export function useProblemsChangedListener() {
  const invalidate = useInvalidate();
  useEffect(() => {
    const unlisten = listen("problems-changed", invalidate);
    return () => {
      unlisten.then((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function useAddProblem() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (input: AddProblemInput) => {
      // Si ese problema se acaba de borrar (y aún se podía deshacer), el borrado va primero.
      await flushDeletes((slug) => inputMatchesSlug(input.input, slug));
      return api.addProblem(input);
    },
    onSuccess: invalidate,
  });
}

/** Aplica el cambio a un problema en una lista cacheada; lo quita si ya no encaja en su filtro. */
function patchList(list: Problem[], filter: ProblemFilter | undefined, id: number, patch: ProblemPatch): Problem[] {
  const now = Math.floor(Date.now() / 1000);
  return list.flatMap((p) => {
    if (p.id !== id) return [p];
    const next: Problem = { ...p, ...patch, note: patch.note !== undefined ? patch.note.trim() || null : p.note };
    if (patch.status === "solved") next.solvedAt = p.solvedAt ?? now;
    if (patch.status === "todo") next.solvedAt = null;
    if (filter?.status && next.status !== filter.status) return [];
    if (filter?.priority !== undefined && next.priority !== filter.priority) return [];
    return [next];
  });
}

export function useUpdateProblem() {
  const qc = useQueryClient();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: ProblemPatch }) => api.updateProblem(id, patch),
    // Actualización optimista: lista y contadores cambian sin esperar al backend.
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: keys.problems });
      const snapshot = qc.getQueriesData<Problem[]>({ queryKey: keys.problems });
      for (const [key, data] of snapshot) {
        if (data) qc.setQueryData(key, patchList(data, key[1] as ProblemFilter | undefined, id, patch));
      }
      return { snapshot };
    },
    onError: (_e, _vars, ctx) => ctx?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: invalidate,
  });
}

export function useRetryMetadata() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: api.retryMetadata, onSuccess: invalidate });
}

// --- ajustes y sincronización ---

export function useSettings() {
  return useQuery({ queryKey: keys.settings, queryFn: api.getSettings, staleTime: Infinity });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.updateSettings,
    onSuccess: (saved) => qc.setQueryData(keys.settings, saved),
  });
}

export function usePairingInfo(enabled = true) {
  return useQuery({ queryKey: keys.pairing, queryFn: api.getPairingInfo, enabled });
}

export function useRegenerateToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.regenerateToken,
    onSuccess: (info) => qc.setQueryData(keys.pairing, info),
  });
}

/** Estado de la sincronización; se actualiza con el evento `sync-status` que emite Rust. */
export function useSyncStatus() {
  const qc = useQueryClient();
  useEffect(() => {
    const unlisten = listen<SyncStatus>("sync-status", (e) => qc.setQueryData(keys.syncStatus, e.payload));
    return () => {
      unlisten.then((f) => f());
    };
  }, [qc]);
  return useQuery({ queryKey: keys.syncStatus, queryFn: api.getSyncStatus, staleTime: Infinity });
}

// --- respaldo en JSON (RF15) ---

const JSON_FILTER = [{ name: "Respaldo de LeetMinder", extensions: ["json"] }];

/** Pide dónde guardar y exporta. Devuelve cuántos problemas se guardaron, o `null` si se canceló. */
export function useExportJson() {
  return useMutation({
    mutationFn: async () => {
      // Lo que aún se puede deshacer no debe acabar en el respaldo.
      await flushDeletes();
      const path = await saveDialog({ defaultPath: backupFileName(), filters: JSON_FILTER });
      return path ? api.exportJson(path) : null;
    },
  });
}

/** Pide un archivo y lo importa (fusiona). Devuelve el resumen, o `null` si se canceló. */
export function useImportJson() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async () => {
      const path = await openDialog({ multiple: false, directory: false, filters: JSON_FILTER });
      if (!path) return null;
      // Un borrado pendiente se aplicaría después y quitaría lo que el respaldo trae de vuelta.
      await flushDeletes();
      return api.importJson(path);
    },
    onSuccess: (summary) => {
      if (summary) invalidate();
    },
  });
}

export function useSyncNow() {
  return useMutation({ mutationFn: api.syncNow });
}
