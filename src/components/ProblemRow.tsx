import { forwardRef, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArchiveIcon, ArchiveRestoreIcon, ArrowUpRightIcon, ExternalLinkIcon, FlagIcon, LockIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { problemLabel, relativeTime } from "@/lib/format";
import type { Problem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DifficultyBadge } from "./badges";

export interface ProblemActions {
  onToggleSolved: (p: Problem) => void;
  onOpen: (p: Problem) => void;
  onEdit: (p: Problem) => void;
  onArchive: (p: Problem) => void;
  onDelete: (p: Problem) => void;
  onFilterTag?: (slug: string) => void;
}

interface RowProps extends ProblemActions {
  problem: Problem;
  /** Fila seleccionada con el teclado. */
  selected?: boolean;
  /** La fila está saliendo de la lista (animación de colapso). */
  leaving?: boolean;
  /** Estado mostrado mientras sale (p. ej. "solved" antes de que llegue la respuesta). */
  displayStatus?: Problem["status"];
  /** Posición en la lista: escalona la animación de entrada. */
  index?: number;
  onSelect?: (p: Problem) => void;
}

function RowAction({
  label,
  onClick,
  className,
  action,
  children,
}: {
  label: string;
  onClick: () => void;
  className?: string;
  /** Identificador estable (data-action) para localizar el botón, p. ej. como origen de un modal. */
  action?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-action={action}
      onClick={onClick}
      className={cn(
        "grid size-7 place-items-center rounded-full text-muted-foreground transition-[color,background-color,scale] duration-200 hover:scale-110 active:scale-90 active:duration-75 hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&_svg]:size-4",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Nota recortada a 2 líneas; clic para expandir si no cabe. */
function Note({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !expanded) setOverflows(el.scrollHeight > el.clientHeight + 1);
  }, [text, expanded]);

  return (
    <p
      ref={ref}
      onClick={() => overflows && setExpanded((e) => !e)}
      className={cn(
        "mt-1.5 text-sm whitespace-pre-wrap text-muted-foreground italic",
        !expanded && "line-clamp-2",
        overflows && "cursor-pointer hover:text-foreground",
      )}
      title={overflows ? (expanded ? "Clic para contraer" : "Clic para ver la nota completa") : undefined}
    >
      <span key={String(expanded)} className="animate-blur-in">
        {text}
      </span>
    </p>
  );
}

export const ProblemRow = forwardRef<HTMLLIElement, RowProps>(function ProblemRow(
  { problem: p, selected, leaving, displayStatus, index = 0, onSelect, ...a },
  ref,
) {
  const status = displayStatus ?? p.status;
  const solved = status === "solved";
  const archived = status === "archived";
  const when = solved && p.solvedAt ? p.solvedAt : p.addedAt;
  // Índice al montar: si cambiara después, el nuevo animation-delay podría repetir la entrada.
  const [enterIndex] = useState(index);

  return (
    <li
      ref={ref}
      data-selected={selected || undefined}
      aria-selected={selected}
      onMouseDown={() => onSelect?.(p)}
      style={{ "--i": enterIndex } as CSSProperties}
      className={cn(
        "grid animate-blur-in grid-rows-[1fr] blur-stagger transition-[grid-template-rows,opacity,translate,filter] duration-300 ease-out",
        leaving && "pointer-events-none translate-x-3 grid-rows-[0fr] opacity-0 blur-[6px]",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <div
          className={cn(
            "group relative flex items-start gap-3 px-5 py-4 transition-colors duration-150 hover:bg-foreground/[0.03] dark:hover:bg-white/[0.03]",
            selected &&
              "bg-foreground/[0.045] shadow-[inset_2px_0_0_var(--color-primary)] hover:bg-foreground/[0.045] dark:bg-white/[0.05] dark:hover:bg-white/[0.05]",
          )}
        >
          <Checkbox
            className="mt-[3px] size-[18px] rounded-[5px] border-foreground/30 bg-card"
            checked={solved}
            disabled={archived}
            onCheckedChange={() => a.onToggleSolved(p)}
            aria-label={solved ? "Marcar como pendiente" : "Marcar como resuelto"}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <button
                type="button"
                onClick={() => a.onOpen(p)}
                className={cn(
                  "inline-flex min-w-0 items-center gap-1 text-left text-base font-medium tracking-[-0.01em] decoration-foreground/30 underline-offset-4 hover:underline",
                  solved && "text-muted-foreground line-through",
                )}
                title="Abrir en LeetCode"
              >
                <span className="truncate">{problemLabel(p)}</span>
                <ArrowUpRightIcon
                  aria-hidden
                  className="size-3.5 shrink-0 text-muted-foreground opacity-0 blur-[2px] transition-[opacity,filter] group-hover:opacity-100 group-hover:blur-none"
                />
              </button>
              {p.priority === 2 && (
                <FlagIcon role="img" aria-label="Prioridad alta" className="size-3.5 shrink-0 text-muted-foreground/70">
                  <title>Prioridad alta</title>
                </FlagIcon>
              )}
              {p.isPaid && <LockIcon className="size-3.5 text-amber-600" aria-label="Premium" />}
              {p.difficulty && <DifficultyBadge difficulty={p.difficulty} />}
              {!p.metadataOk && (
                <Badge variant="outline" className="text-muted-foreground" title="LeetCode no respondió; se reintentará">
                  sin metadatos
                </Badge>
              )}
            </div>
            {p.tags.length > 0 && (
              <ul className="mt-1 flex flex-wrap items-center gap-y-0.5 text-xs text-muted-foreground" data-testid="tags" aria-label="Tags">
                {p.tags.map((t) => (
                  <li
                    key={t.slug}
                    className="flex items-center not-first:before:px-1.5 not-first:before:text-muted-foreground/50 not-first:before:content-['·']"
                  >
                    <button
                      type="button"
                      onClick={() => a.onFilterTag?.(t.slug)}
                      className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                      title={`Filtrar por ${t.name}`}
                    >
                      {t.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {p.note && <Note text={p.note} />}
          </div>

          <div className="relative flex h-7 min-w-[120px] shrink-0 items-center justify-end">
            <span
              key={solved ? "solved" : "added"}
              className="animate-blur-in text-xs text-muted-foreground/80 transition-[opacity,filter] group-focus-within:opacity-0 group-focus-within:blur-[3px] group-hover:opacity-0 group-hover:blur-[3px]"
              title={new Date(when * 1000).toLocaleString()}
            >
              {solved && p.solvedAt ? `resuelto ${relativeTime(p.solvedAt)}` : `añadido ${relativeTime(p.addedAt)}`}
            </span>
            <div className="absolute right-0 flex items-center gap-0.5 rounded-full bg-card/90 opacity-0 blur-[3px] transition-[opacity,filter] group-focus-within:opacity-100 group-focus-within:blur-none group-hover:opacity-100 group-hover:blur-none">
              <RowAction label="Abrir en LeetCode" onClick={() => a.onOpen(p)}>
                <ExternalLinkIcon />
              </RowAction>
              <RowAction label="Editar nota y prioridad" action="edit" onClick={() => a.onEdit(p)}>
                <PencilIcon />
              </RowAction>
              <RowAction label={archived ? "Desarchivar" : "Archivar"} onClick={() => a.onArchive(p)}>
                {archived ? <ArchiveRestoreIcon key="restore" className="animate-blur-in" /> : <ArchiveIcon key="archive" className="animate-blur-in" />}
              </RowAction>
              <RowAction label="Eliminar" onClick={() => a.onDelete(p)} className="hover:bg-destructive/15 hover:text-destructive">
                <Trash2Icon />
              </RowAction>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
});
