import type { AddInput } from "./api";
import { parseSlug } from "./slug";

/**
 * Enlace `leetminder://add?slug=…` para abrir la app cuando está cerrada.
 * Espejo de `deeplink::parse` en Rust: si cambia allí, cambia aquí.
 * Devuelve `null` si la entrada no es un problema de LeetCode.
 */
export function deepLinkUrl({ input, priority, note }: AddInput): string | null {
  const slug = parseSlug(input);
  if (!slug) return null;
  const params = new URLSearchParams({ slug, priority: String(priority) });
  const trimmed = note?.trim();
  if (trimmed) params.set("note", trimmed);
  return `leetminder://add?${params}`;
}
