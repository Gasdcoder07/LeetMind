import { useState, type ReactNode } from "react";
import { MinusIcon, SquareIcon, XIcon } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { cn } from "@/lib/utils";

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

function WindowButton({ label, onClick, className, children }: { label: string; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "grid size-7 place-items-center rounded-full text-muted-foreground transition-[color,background-color,scale] duration-200 hover:scale-110 active:scale-90 active:duration-75 hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-3.5",
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * Marco de la ventana sin bordes: superficie redondeada, resplandor verde de marca,
 * franja superior arrastrable y controles de ventana propios.
 */
export function WindowShell({ children }: { children: ReactNode }) {
  const win = isTauri ? getCurrentWindow() : null;
  const [scrolled, setScrolled] = useState(false);

  return (
    <div className="relative isolate h-full overflow-hidden rounded-window bg-background">
      {/* Resplandor (Figma: elipse 615×701, #45D6A0, blur 646, abajo a la derecha).
          Degradado radial en vez de `filter: blur()`: en WebKitGTK un blur de 220px se
          re-rasteriza en cada repintado (p. ej. al abrir un Select) y lo vuelve lento. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -z-10 h-[1740px] w-[1660px] opacity-45"
        style={{
          left: "calc(40% - 420px)",
          top: "calc(36% - 420px)",
          background:
            "radial-gradient(closest-side, color-mix(in srgb, var(--color-glow) 80%, transparent) 0%, color-mix(in srgb, var(--color-glow) 55%, transparent) 30%, color-mix(in srgb, var(--color-glow) 22%, transparent) 60%, color-mix(in srgb, var(--color-glow) 6%, transparent) 82%, transparent 100%)",
        }}
      />

      {/* Desenfoque superior estilo Apple: aparece al hacer scroll para que el contenido
          no tape los controles de ventana. El degradado de la máscara difumina su borde. */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 z-30 h-16 bg-background/55 backdrop-blur-xl backdrop-saturate-150 transition-opacity duration-300",
          "[mask-image:linear-gradient(to_bottom,black_55%,transparent)]",
          scrolled ? "opacity-100" : "opacity-0",
        )}
      />

      {/* Zona de arrastre + controles de ventana */}
      <div data-tauri-drag-region className="absolute inset-x-0 top-0 z-40 flex h-11 justify-end pt-3.5 pr-5" onDoubleClick={() => win?.toggleMaximize()}>
        {win && (
          <div className="flex gap-1 opacity-60 transition-opacity hover:opacity-100">
            <WindowButton label="Minimizar" onClick={() => win.minimize()}>
              <MinusIcon />
            </WindowButton>
            <WindowButton label="Maximizar" onClick={() => win.toggleMaximize()}>
              <SquareIcon />
            </WindowButton>
            <WindowButton label="Cerrar (sigue en la bandeja)" onClick={() => win.close()} className="hover:bg-destructive/15 hover:text-destructive">
              <XIcon />
            </WindowButton>
          </div>
        )}
      </div>

      <div className="app-scroll h-full overflow-y-auto" onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}>
        {children}
      </div>
    </div>
  );
}
