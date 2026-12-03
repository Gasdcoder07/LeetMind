import { useLayoutEffect, useRef, useState } from "react";

/**
 * Para modales que "salen" del elemento que los abre (clase `.origin-dialog` de index.css):
 * al abrirse mide, antes del primer pintado, el desplazamiento del centro del ancla respecto
 * al centro de la ventana y lo devuelve como variables CSS `--from-x` / `--from-y`.
 * Sin ancla devuelve `undefined` y el modal crece desde el centro.
 */
export function useDialogOrigin(
  open: boolean,
  getAnchor: (() => Element | null | undefined) | undefined,
): React.CSSProperties | undefined {
  const [origin, setOrigin] = useState<React.CSSProperties>();
  const anchorRef = useRef(getAnchor);
  anchorRef.current = getAnchor;

  useLayoutEffect(() => {
    if (!open) return;
    const r = anchorRef.current?.()?.getBoundingClientRect();
    if (!r) {
      setOrigin(undefined);
      return;
    }
    setOrigin({
      "--from-x": `${r.left + r.width / 2 - window.innerWidth / 2}px`,
      "--from-y": `${r.top + r.height / 2 - window.innerHeight / 2}px`,
    } as React.CSSProperties);
  }, [open]);

  return origin;
}
