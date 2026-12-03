import type { Problem } from "./types";

/** Minúsculas y sin acentos, para comparar sin importar «á» vs «a». */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Texto buscable del problema: el título, o el slug legible si aún no hay metadatos. */
const titleOf = (p: Problem) => p.title ?? p.slug.replace(/-/g, " ");

/** Puntuación de una coincidencia (mayor es mejor); 0 si no coincide. */
function score(p: Problem, q: string): number {
  const num = q.replace(/^#/, "");
  if (/^\d+$/.test(num) && p.frontendId === num) return 100;
  if (q.startsWith("#")) return 0;
  const title = fold(titleOf(p));
  if (title.startsWith(q)) return 80;
  if (title.split(/[\s\-–—:,.()]+/).some((w) => w.startsWith(q))) return 60;
  if (title.includes(q)) return 40;
  if (p.slug.includes(q.replace(/\s+/g, "-"))) return 20;
  return 0;
}

/**
 * Busca por número (`12` o `#12`), título o slug. Devuelve los mejores `limit`
 * resultados; con la consulta vacía, ninguno.
 */
export function searchProblems(problems: Problem[], query: string, limit = 8): Problem[] {
  const q = fold(query.trim());
  if (!q) return [];
  return problems
    .map((p, i) => ({ p, i, s: score(p, q) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((r) => r.p);
}

/** Rango `[inicio, fin)` de `query` dentro de `text` (sin acentos ni mayúsculas), o null. */
export function matchRange(text: string, query: string): [number, number] | null {
  const q = fold(query.trim().replace(/^#/, ""));
  if (!q) return null;
  const folded = fold(text);
  // Si plegar cambia la longitud, los índices no corresponden: mejor no resaltar.
  if (folded.length !== text.length) return null;
  const at = folded.indexOf(q);
  return at < 0 ? null : [at, at + q.length];
}
