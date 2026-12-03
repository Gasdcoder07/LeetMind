import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { SearchIcon } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { problemLabel } from "@/lib/format";
import { matchRange, searchProblems } from "@/lib/search";
import type { Problem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DifficultyBadge } from "./badges";


interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Todos los problemas. */
  problems: Problem[];
  onPick: (p: Problem) => void;
}

/** Paleta flotante para saltar a un problema por número o título (se abre con «/»). */
export function SearchPalette({ open, onOpenChange, problems, onPick }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[14vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Buscar problema</DialogTitle>
        {/* El cuerpo se desmonta al cerrar, así la consulta empieza vacía cada vez. */}
        <PaletteBody
          problems={problems}
          onPick={(p) => {
            onOpenChange(false);
            onPick(p);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function Highlight({ text, query }: { text: string; query: string }) {
  const r = matchRange(text, query);
  if (!r) return <>{text}</>;
  return (
    <>
      {text.slice(0, r[0])}
      <mark className="rounded-[3px] bg-primary/15 text-foreground">{text.slice(r[0], r[1])}</mark>
      {text.slice(r[1])}
    </>
  );
}

function PaletteBody({ problems, onPick }: { problems: Problem[]; onPick: (p: Problem) => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();

  const searching = query.trim().length > 0;
  const results = useMemo(() => searchProblems(problems, query), [problems, query]);

  // El activo vuelve arriba al cambiar la consulta.
  useEffect(() => setActive(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const move = (delta: number) =>
    setActive((i) => (results.length === 0 ? 0 : (i + delta + results.length) % results.length));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === "ArrowDown" || (ctrl && e.key === "j")) move(1);
    else if (e.key === "ArrowUp" || (ctrl && e.key === "k")) move(-1);
    else if (e.key === "Enter") {
      const p = results[active];
      if (p) onPick(p);
    } else return;
    e.preventDefault();
  };

  const optionId = (i: number) => `${id}-opt-${i}`;

  return (
    <>
      <div className="flex items-center gap-3 px-5">
        <SearchIcon className="size-5 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Buscar por título o número…"
          aria-label="Buscar problema"
          role="combobox"
          aria-expanded={searching && results.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={results[active] ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
      </div>

      {searching &&
        (results.length === 0 ? (
          <p key="empty" className="animate-in border-t border-border px-5 py-6 text-center text-muted-foreground duration-150 fade-in-0">
            Sin resultados
          </p>
        ) : (
          <ul
            ref={listRef}
            id={`${id}-list`}
            role="listbox"
            aria-label="Resultados"
            className="max-h-[min(50vh,22rem)] overflow-y-auto border-t border-border p-2"
          >
            {results.map((p, i) => (
              <li
                key={p.id}
                id={optionId(i)}
                data-index={i}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => i !== active && setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onPick(p)}
                className={cn(
                  "flex animate-in cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-150 fade-in-0",
                  i === active ? "bg-muted" : "hover:bg-muted/50",
                )}
              >
                <span className={cn("min-w-0 flex-1 truncate", p.status !== "todo" && "text-muted-foreground")}>
                  <Highlight text={problemLabel(p)} query={query} />
                </span>
                {p.difficulty && <DifficultyBadge difficulty={p.difficulty} />}
              </li>
            ))}
          </ul>
        ))}
    </>
  );
}
