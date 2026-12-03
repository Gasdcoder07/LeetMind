/**
 * Catálogo de atajos de teclado de la app.
 *
 * Todavía no hay una sección visible que los liste: este catálogo queda como fuente
 * única para esa futura sección y para los atributos de accesibilidad
 * (`aria-keyshortcuts`). Los listeners siguen viviendo en cada componente.
 */
export interface Shortcut {
  /** Teclas tal como se mostrarían al usuario. */
  keys: string[];
  description: string;
  /** Valor para `aria-keyshortcuts` (sintaxis WAI-ARIA). */
  aria: string;
}

export const SHORTCUTS = {
  add: { keys: ["Ctrl", "N"], description: "Añadir problema", aria: "Control+N Meta+N" },
  search: { keys: ["/"], description: "Buscar problema", aria: "/" },
  next: { keys: ["J"], description: "Siguiente problema", aria: "J ArrowDown" },
  prev: { keys: ["K"], description: "Problema anterior", aria: "K ArrowUp" },
  toggleSolved: { keys: ["X"], description: "Marcar resuelto", aria: "X" },
  open: { keys: ["Enter"], description: "Abrir en LeetCode", aria: "Enter O" },
  edit: { keys: ["E"], description: "Editar", aria: "E" },
  archive: { keys: ["A"], description: "Archivar", aria: "A" },
  remove: { keys: ["Supr"], description: "Eliminar", aria: "Delete" },
  deselect: { keys: ["Esc"], description: "Quitar selección", aria: "Escape" },
} as const satisfies Record<string, Shortcut>;
