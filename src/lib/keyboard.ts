/** true si el evento viene de un campo de texto o de un diálogo/menú abierto (no robar sus teclas). */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true;
  return !!target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]');
}

/** true si hay un diálogo modal abierto. */
export const dialogOpen = () => !!document.querySelector('[role="dialog"], [role="alertdialog"]');
