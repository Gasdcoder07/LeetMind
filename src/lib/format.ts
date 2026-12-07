import type { AppError, ImportSummary, Problem } from "./types";

/** "1. Two Sum", o el slug si aún no hay metadatos. */
export function problemLabel(p: Pick<Problem, "frontendId" | "title" | "slug">): string {
  if (p.title) return p.frontendId ? `${p.frontendId}. ${p.title}` : p.title;
  return p.slug;
}

export function problemUrl(slug: string): string {
  return `https://leetcode.com/problems/${slug}/`;
}

export function errorMessage(e: unknown): string {
  if (typeof e === "string") return e;
  if (e && typeof e === "object" && "message" in e) return String((e as AppError).message);
  return "Error desconocido";
}

const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });

/** Fecha relativa a partir de segundos unix ("hace 3 días"). */
export function relativeTime(unixSecs: number, now = Date.now()): string {
  const diff = unixSecs - Math.floor(now / 1000);
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), "month");
  return rtf.format(Math.round(diff / (86400 * 365)), "year");
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Aviso tras importar un respaldo: "2 nuevos, 1 completado". */
export function importSummaryText({ added, merged, unchanged }: ImportSummary): string {
  if (added + merged === 0) {
    return unchanged > 0 ? "Nada que importar: ya tenías todos esos problemas." : "El respaldo está vacío.";
  }
  const parts = [];
  if (added > 0) parts.push(plural(added, "nuevo", "nuevos"));
  if (merged > 0) parts.push(plural(merged, "completado", "completados"));
  if (unchanged > 0) parts.push(plural(unchanged, "sin cambios", "sin cambios"));
  return `Importado: ${parts.join(", ")}.`;
}

/** Nombre sugerido para el respaldo: `leetminder-2026-12-04.json` (fecha local). */
export function backupFileName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `leetminder-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}
