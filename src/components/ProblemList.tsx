import { useEffect, useRef, useState, type ReactNode } from "react";
import { InboxIcon, SearchXIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, cancelDelete, flushDeletes, setPendingDeleteToast, useScheduleDelete, useUpdateProblem } from "@/lib/api";
import { errorMessage, problemLabel } from "@/lib/format";
import { dialogOpen, isTypingTarget } from "@/lib/keyboard";
import type { Problem, ProblemPatch, Status } from "@/lib/types";
import { EditProblemDialog } from "./EditProblemDialog";
import { ProblemRow } from "./ProblemRow";

/** Duración de la animación de salida de una fila (coincide con `duration-300`). */
const EXIT_MS = 300;
/** Tiempo para deshacer un borrado antes de enviarlo al backend. */
const UNDO_MS = 5000;

interface Props {
  problems: Problem[];
  isLoading: boolean;
  /** Estado filtrado: decide si una fila sale de la lista al cambiar de estado. */
  statusFilter?: Status;
  hasFilters: boolean;
  emptyHint: string;
  onClearFilters: () => void;
  onAdd: () => void;
  onFilterTag: (slug: string) => void;
  /** Problema a seleccionar y mostrar (desde la paleta de búsqueda); `n` distingue repeticiones. */
  reveal?: { id: number; n: number } | null;
}

function EmptyState({ icon, children, action }: { icon: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex animate-blur-in flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <div className="grid size-14 place-items-center rounded-full bg-card text-muted-foreground shadow-soft [&_svg]:size-6">{icon}</div>
      <p className="text-lg">{children}</p>
      {action}
    </div>
  );
}

function SkeletonList() {
  return (
    <ul aria-busy aria-label="Cargando" className="animate-blur-in divide-y divide-border overflow-hidden rounded-pill bg-card shadow-soft ring-1 ring-border">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex animate-pulse items-start gap-3 px-5 py-4">
          <div className="mt-0.5 size-[18px] rounded-[5px] bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-1/2 rounded-full bg-muted" />
            <div className="h-3 w-1/3 rounded-full bg-muted" />
          </div>
          <div className="h-3 w-16 rounded-full bg-muted" />
        </li>
      ))}
    </ul>
  );
}

export function ProblemList({ problems, isLoading, statusFilter, hasFilters, emptyHint, onClearFilters, onAdd, onFilterTag, reveal }: Props) {
  const [editing, setEditing] = useState<Problem | null>(null);
  /** Filas animando su salida, con el estado que deben mostrar mientras tanto. */
  const [leaving, setLeaving] = useState<Map<number, Status | undefined>>(new Map());
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const rowRefs = useRef(new Map<number, HTMLLIElement>());
  const update = useUpdateProblem();
  const scheduleDelete = useScheduleDelete();

  // `problems` ya llega sin los borrados pendientes (ver useProblems).
  const visible = problems;

  const setLeavingId = (id: number, status: Status | undefined | null) =>
    setLeaving((m) => {
      const next = new Map(m);
      if (status === null) next.delete(id);
      else next.set(id, status);
      return next;
    });

  // Olvida las filas que ya no vienen del backend.
  useEffect(() => {
    const ids = new Set(problems.map((p) => p.id));
    setLeaving((m) => ([...m.keys()].some((id) => !ids.has(id)) ? new Map([...m].filter(([id]) => ids.has(id))) : m));
  }, [problems]);

  // Al cerrar la app, los borrados pendientes se ejecutan ya.
  useEffect(() => {
    const flush = () => void flushDeletes();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  // Selecciona el problema pedido en cuanto su fila esté en la lista (tras un posible cambio de filtros).
  const revealed = useRef<number | null>(null);
  useEffect(() => {
    if (!reveal || revealed.current === reveal.n) return;
    const row = rowRefs.current.get(reveal.id);
    if (!row) return;
    revealed.current = reveal.n;
    setSelectedId(reveal.id);
    row.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [reveal, visible]);

  const patch = (p: Problem, patch: ProblemPatch) =>
    update.mutate(
      { id: p.id, patch },
      {
        onError: (e) => {
          setLeavingId(p.id, null);
          toast.error(errorMessage(e));
        },
      },
    );

  /** Cambia el estado; si la fila deja de encajar en el filtro, primero la anima hacia fuera. */
  const changeStatus = (p: Problem, status: Status) => {
    const run = () => patch(p, { status });
    if (statusFilter !== undefined && status !== statusFilter) {
      setLeavingId(p.id, status);
      setTimeout(run, EXIT_MS);
    } else run();
  };

  const toggleSolved = (p: Problem) => changeStatus(p, p.status === "solved" ? "todo" : "solved");

  const archive = (p: Problem) => changeStatus(p, p.status === "archived" ? "todo" : "archived");

  const remove = (p: Problem) => {
    setLeavingId(p.id, undefined);
    setTimeout(() => {
      scheduleDelete(p, UNDO_MS, (e) => {
        setLeavingId(p.id, null);
        toast.error(errorMessage(e));
      });
      const toastId = toast(`Eliminado «${problemLabel(p)}»`, {
        duration: UNDO_MS,
        action: {
          label: "Deshacer",
          onClick: () => {
            if (cancelDelete(p.id)) setLeavingId(p.id, null);
          },
        },
      });
      setPendingDeleteToast(p.id, toastId);
    }, EXIT_MS);
  };

  const open = (p: Problem) => api.openProblem(p.slug).catch((e) => toast.error(errorMessage(e)));

  // Atajos: j/k o flechas mueven la selección; x resuelve; Enter/o abre; e edita; a archiva; Supr elimina.
  const handlers = useRef({ toggleSolved, archive, remove, open, setEditing });
  handlers.current = { toggleSolved, archive, remove, open, setEditing };
  const navigable = visible.filter((p) => !leaving.has(p.id));
  const navRef = useRef(navigable);
  navRef.current = navigable;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target) || dialogOpen()) return;
      const list = navRef.current;
      if (list.length === 0) return;
      const idx = list.findIndex((p) => p.id === selectedId);
      const current = idx >= 0 ? list[idx] : undefined;
      const move = (to: number) => {
        const p = list[Math.max(0, Math.min(list.length - 1, to))];
        setSelectedId(p.id);
        rowRefs.current.get(p.id)?.scrollIntoView({ block: "nearest" });
      };
      const h = handlers.current;

      switch (e.key) {
        case "j":
        case "ArrowDown":
          move(idx + 1);
          break;
        case "k":
        case "ArrowUp":
          move(idx < 0 ? 0 : idx - 1);
          break;
        case "Escape":
          setSelectedId(null);
          return;
        case "x":
          if (current) h.toggleSolved(current);
          break;
        case "Enter":
        case "o":
          if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return;
          if (current) h.open(current);
          break;
        case "e":
          if (current) h.setEditing(current);
          break;
        case "a":
          if (current) h.archive(current);
          break;
        case "Delete":
        case "#":
          if (current) h.remove(current);
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  if (isLoading) return <SkeletonList />;
  if (visible.length === 0)
    return hasFilters ? (
      <EmptyState
        key="filtered"
        icon={<SearchXIcon />}
        action={
          <Button variant="outline" className="h-9 rounded-pill border-0 bg-card px-4 shadow-soft" onClick={onClearFilters}>
            Limpiar filtros
          </Button>
        }
      >
        {emptyHint}
      </EmptyState>
    ) : (
      <EmptyState
        key="empty"
        icon={<InboxIcon />}
        action={
          <Button className="h-9 rounded-pill px-4" onClick={onAdd}>
            Añadir problema
          </Button>
        }
      >
        {emptyHint}
      </EmptyState>
    );

  return (
    <>
      <ul className="animate-blur-in divide-y divide-border overflow-hidden rounded-pill bg-card shadow-soft ring-1 ring-border">
        {visible.map((p, i) => (
          <ProblemRow
            key={p.id}
            index={i}
            ref={(el) => {
              if (el) rowRefs.current.set(p.id, el);
              else rowRefs.current.delete(p.id);
            }}
            problem={p}
            selected={p.id === selectedId}
            leaving={leaving.has(p.id)}
            displayStatus={leaving.get(p.id)}
            onSelect={(p) => setSelectedId(p.id)}
            onToggleSolved={toggleSolved}
            onOpen={open}
            onEdit={setEditing}
            onArchive={archive}
            onDelete={remove}
            onFilterTag={onFilterTag}
          />
        ))}
      </ul>
      <p className="-mt-3 hidden animate-blur-in px-2 text-xs text-muted-foreground sm:block">
        <kbd className="font-sans">j</kbd>/<kbd className="font-sans">k</kbd> moverse · <kbd className="font-sans">x</kbd> resolver ·{" "}
        <kbd className="font-sans">Enter</kbd> abrir · <kbd className="font-sans">e</kbd> editar · <kbd className="font-sans">a</kbd> archivar ·{" "}
        <kbd className="font-sans">/</kbd> buscar · <kbd className="font-sans">Ctrl+N</kbd> añadir
      </p>
      <EditProblemDialog
        problem={editing}
        onClose={() => setEditing(null)}
        getAnchor={() => editing && rowRefs.current.get(editing.id)?.querySelector('[data-action="edit"]')}
      />
    </>
  );
}
