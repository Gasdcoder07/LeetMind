import { relativeTime } from "./format";
import type { SyncStatus } from "./types";

/** Texto del botón de sincronización (tooltip): estado, última sync o error. */
export function syncTitle(username: string | null, status: SyncStatus | undefined, now = Date.now()): string {
  if (!username) return "Configura tu usuario de LeetCode para sincronizar";
  if (status?.running) return `Sincronizando con @${username}…`;
  const lines = [`Sincronizar ahora (@${username})`];
  if (status?.lastError) lines.push(`Error: ${status.lastError}`);
  if (status?.lastOkAt) lines.push(`Última sincronización: ${relativeTime(status.lastOkAt, now)}`);
  else if (!status?.lastError) lines.push("Aún no se ha sincronizado");
  return lines.join("\n");
}

/** Mensaje tras una sincronización manual. */
export function syncResultMessage(solved: number): string {
  if (solved === 0) return "Todo al día: no hay pendientes nuevos resueltos";
  return solved === 1 ? "1 problema marcado como resuelto" : `${solved} problemas marcados como resueltos`;
}
