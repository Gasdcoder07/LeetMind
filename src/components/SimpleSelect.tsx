import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Option {
  value: string;
  label: string;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  ariaLabel: string;
  className?: string;
  /**
   * "pill": control grande (46px, sombra suave).
   * "chip": control compacto de la barra de filtros.
   */
  variant?: "default" | "pill" | "chip";
  /** Resalta el control (filtro aplicado). */
  active?: boolean;
  /** Texto del trigger cuando `value` es `emptyValue` (p. ej. "Dificultad" en vez de "Todas"). */
  emptyLabel?: string;
  emptyValue?: string;
  /** Icono a la izquierda para reconocer el control de un vistazo sin leer la etiqueta. */
  icon?: LucideIcon;
}

/** Select de una sola opción con etiquetas, sobre el Select de shadcn. */
export function SimpleSelect({
  value,
  onChange,
  options,
  ariaLabel,
  className,
  variant = "default",
  active = false,
  emptyLabel,
  emptyValue,
  icon: Icon,
}: Props) {
  return (
    // modal={false}: un filtro no necesita bloquear el scroll ni volver inerte la página;
    // el modo modal fuerza un re-layout/repintado de toda la ventana al abrir.
    <Select modal={false} items={options} value={value} onValueChange={(v) => v != null && onChange(String(v))}>
      <SelectTrigger
        aria-label={ariaLabel}
        className={cn(
          "min-w-28 transition-[color,background-color,scale] duration-200 active:scale-[0.97] active:duration-75",
          variant === "pill" &&
            "h-[46px]! min-w-[132px] rounded-pill border-0 bg-card px-4 text-[15px] shadow-soft dark:bg-card dark:hover:bg-accent",
          variant === "chip" &&
            "h-9! min-w-0 gap-1.5 rounded-full border-0 bg-card px-3.5 text-sm shadow-soft hover:bg-accent dark:bg-card dark:hover:bg-accent",
          variant === "chip" && active && "bg-accent font-medium text-accent-foreground ring-1 ring-primary/60 dark:bg-accent",
          className,
        )}
      >
        {Icon && (
          <Icon
            aria-hidden
            strokeWidth={2.25}
            className={cn(
              "size-3.5! text-muted-foreground transition-colors duration-200",
              variant === "pill" && "size-4!",
              active && "text-primary",
            )}
          />
        )}
        {/* Ancho estable: todas las etiquetas posibles ocupan la misma celda de la grid
            (invisibles), así el trigger mide lo que la más larga y no salta al cambiar. */}
        <span className="grid min-w-0 flex-1">
          {[...options.map((o) => o.label), ...(emptyLabel !== undefined ? [emptyLabel] : [])].map((label, i) => (
            <span key={i} aria-hidden className="invisible col-start-1 row-start-1 truncate">
              {label}
            </span>
          ))}
          <SelectValue className="col-start-1 row-start-1 block min-w-0 truncate">
            {(v: unknown) => (
              <span key={String(v)} className="animate-blur-in">
                {emptyLabel !== undefined && String(v) === emptyValue
                  ? emptyLabel
                  : (options.find((o) => o.value === String(v))?.label ?? String(v))}
              </span>
            )}
          </SelectValue>
        </span>
      </SelectTrigger>
      {/* Se despliega justo debajo del trigger y con su mismo ancho. */}
      <SelectContent
        alignItemWithTrigger={false}
        align="start"
        sideOffset={6}
        className={cn(
          "w-(--anchor-width) min-w-(--anchor-width) p-1.5",
          variant !== "default" && "rounded-2xl border-0 bg-card shadow-soft ring-1 ring-border",
        )}
      >
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="rounded-xl py-1.5 pr-8 pl-2.5">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
