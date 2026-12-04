/**
 * Saca el slug de una URL de LeetCode o de un slug suelto.
 * Espejo de `leetcode::parse_slug` en Rust: si cambia allí, cambia aquí.
 */
export function parseSlug(input: string): string | null {
  const text = input.trim();
  if (!text) return null;

  let candidate: string;
  const idx = text.indexOf("/problems/");
  if (idx >= 0) {
    candidate = text.slice(idx + "/problems/".length).split(/[/?#]/)[0] ?? "";
  } else if (text.includes("/") || text.includes(".")) {
    // Sin "/problems/": solo se acepta un slug suelto (nada de otras URLs).
    return null;
  } else {
    candidate = text;
  }

  const slug = candidate.toLowerCase();
  const valid = slug !== "" && !slug.startsWith("-") && !slug.endsWith("-") && /^[a-z0-9-]+$/.test(slug);
  return valid ? slug : null;
}
