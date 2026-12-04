import { ArrowUpDownIcon, CircleCheckIcon, FlagIcon, GaugeIcon, TagIcon, XIcon } from "lucide-react";
import { useTags } from "@/lib/api";
import type { Difficulty, Priority, ProblemFilter, SortBy, Status } from "@/lib/types";
import { SimpleSelect } from "./SimpleSelect";
import { ALL, DIFFICULTY_OPTIONS, PRIORITY_OPTIONS, SORT_OPTIONS, STATUS_OPTIONS } from "./options";

interface Props {
  filter: ProblemFilter;
  onChange: (f: ProblemFilter) => void;
}

const orAll = (v: string | number | undefined) => (v === undefined ? ALL : String(v));
const fromAll = <T,>(v: string, map: (v: string) => T = (x) => x as T): T | undefined =>
  v === ALL ? undefined : map(v);

/** Filtros aplicados además del estado y el orden (los que «Limpiar filtros» borra). */
export const hasActiveFilters = (f: ProblemFilter) =>
  !!(f.search || f.difficulty || f.tag || f.priority !== undefined);

export const clearFilters = (f: ProblemFilter): ProblemFilter => ({ status: f.status, sort: f.sort });

export function Filters({ filter, onChange }: Props) {
  const { data: tags = [] } = useTags();
  const set = (patch: Partial<ProblemFilter>) => onChange({ ...filter, ...patch });

  return (
    <div className="flex items-start gap-2">
      {/* El orden va aparte para que nunca baje solo a otra fila: si falta ancho, se envuelven los chips. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <SimpleSelect
          variant="chip"
          ariaLabel="Estado"
          icon={CircleCheckIcon}
          active={filter.status !== "todo"}
          value={orAll(filter.status)}
          onChange={(v) => set({ status: fromAll<Status>(v) })}
          options={STATUS_OPTIONS}
        />
        <SimpleSelect
          variant="chip"
          ariaLabel="Dificultad"
          icon={GaugeIcon}
          active={!!filter.difficulty}
          emptyLabel="Dificultad"
          emptyValue={ALL}
          value={orAll(filter.difficulty)}
          onChange={(v) => set({ difficulty: fromAll<Difficulty>(v) })}
          options={DIFFICULTY_OPTIONS}
        />
        <SimpleSelect
          variant="chip"
          ariaLabel="Prioridad"
          icon={FlagIcon}
          active={filter.priority !== undefined}
          emptyLabel="Prioridad"
          emptyValue={ALL}
          value={orAll(filter.priority)}
          onChange={(v) => set({ priority: fromAll<Priority>(v, (x) => Number(x) as Priority) })}
          options={[{ value: ALL, label: "Todas" }, ...PRIORITY_OPTIONS]}
        />
        <SimpleSelect
          variant="chip"
          ariaLabel="Tag"
          icon={TagIcon}
          active={!!filter.tag}
          emptyLabel="Tag"
          emptyValue={ALL}
          value={orAll(filter.tag)}
          onChange={(v) => set({ tag: fromAll(v) })}
          options={[{ value: ALL, label: "Todos" }, ...tags.map((t) => ({ value: t.slug, label: t.name }))]}
          className="max-w-48"
        />
        {hasActiveFilters(filter) && (
          <button
            type="button"
            onClick={() => onChange(clearFilters(filter))}
            className="flex h-9 animate-blur-in items-center gap-1 rounded-full px-3 text-sm text-muted-foreground transition-[color,background-color,scale] duration-200 hover:scale-105 active:scale-95 active:duration-75 hover:bg-card hover:text-foreground"
          >
            <XIcon className="size-3.5" /> Limpiar filtros
          </button>
        )}
      </div>
      <div className="shrink-0">
        <SimpleSelect
          variant="chip"
          ariaLabel="Orden"
          icon={ArrowUpDownIcon}
          value={filter.sort}
          onChange={(v) => set({ sort: v as SortBy })}
          options={SORT_OPTIONS}
        />
      </div>
    </div>
  );
}
