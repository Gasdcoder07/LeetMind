import { useEffect } from "react";

/** Tiempo mínimo visible del splash (desde el inicio de la carga) para evitar un parpadeo. */
const MIN_VISIBLE_MS = 600;
/** Respaldo por si no llega `transitionend` (coincide con la transición de 300 ms en index.html). */
const FADE_FALLBACK_MS = 500;

/** Desvanece y elimina el splash de `index.html` cuando `ready` pasa a true. */
export function useHideSplash(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const el = document.getElementById("splash");
    if (!el) return;
    const wait = Math.max(0, MIN_VISIBLE_MS - performance.now());
    let fallback: ReturnType<typeof setTimeout> | undefined;
    const t = setTimeout(() => {
      el.classList.add("splash-hide");
      el.addEventListener("transitionend", () => el.remove(), { once: true });
      fallback = setTimeout(() => el.remove(), FADE_FALLBACK_MS);
    }, wait);
    return () => {
      clearTimeout(t);
      if (fallback) {
        clearTimeout(fallback);
        el.remove();
      }
    };
  }, [ready]);
}
