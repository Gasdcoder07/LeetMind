import { cn } from "@/lib/utils";
import { DIFFICULTY_LABEL, type Difficulty, type Priority } from "@/lib/types";

const DIFF_DOT: Record<Difficulty, string> = {
  Easy: "bg-emerald-500",
  Medium: "bg-amber-500",
  Hard: "bg-rose-500",
};

/** Dificultad discreta: punto de color + texto atenuado, sin fondo. */
export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground" title={DIFFICULTY_LABEL[difficulty]}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DIFF_DOT[difficulty])} />
      {difficulty}
    </span>
  );
}

/** Colores de prioridad: distintos de los de dificultad (verde/ámbar/rosa). */
const PRIO_CLASS: Record<Priority, string> = {
  0: "bg-muted-foreground/25",
  1: "bg-sky-500",
  2: "bg-violet-500",
};

/** Punto de color (leyendas, selects). */
export function PriorityDot({ priority }: { priority: Priority }) {
  return <span aria-hidden className={cn("inline-block size-2 shrink-0 rounded-full", PRIO_CLASS[priority])} />;
}
