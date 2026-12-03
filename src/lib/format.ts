import type { AppError, Problem } from "./types";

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
