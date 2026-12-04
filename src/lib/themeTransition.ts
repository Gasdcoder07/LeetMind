/** Cambio de tema animado: el tema nuevo se revela en un círculo que crece desde
 * `origin` (el botón de tema). Usa la View Transitions API; sin ella, o con
 * prefers-reduced-motion, cambia de golpe. */

/** ¿El tema elegido se ve oscuro? «system» depende del sistema operativo. */
export function resolveDark(theme: string): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

/** Distancia de (x, y) a la esquina más lejana de un rectángulo w×h. */
export function maxRadius(x: number, y: number, w: number, h: number): number {
  return Math.hypot(Math.max(x, w - x), Math.max(y, h - y));
}

export function switchTheme(
  next: string,
  setTheme: (theme: string) => void,
  origin: { x: number; y: number },
): void {
  const root = document.documentElement;
  const isDark = resolveDark(next);
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  if (
    isDark === root.classList.contains("dark") ||
    typeof document.startViewTransition !== "function" ||
    reduced
  ) {
    setTheme(next);
    return;
  }

  const r = maxRadius(origin.x, origin.y, window.innerWidth, window.innerHeight);
  root.style.setProperty("--vt-x", `${origin.x}px`);
  root.style.setProperty("--vt-y", `${origin.y}px`);
  root.style.setProperty("--vt-r", `${r}px`);

  const transition = document.startViewTransition(() => {
    // next-themes aplica la clase en un useEffect, que podría llegar tarde para la
    // captura nueva: se aplica aquí a mano y next-themes luego pone la misma.
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
    setTheme(next);
  });

  transition.finished.finally(() => {
    root.style.removeProperty("--vt-x");
    root.style.removeProperty("--vt-y");
    root.style.removeProperty("--vt-r");
  });
}
