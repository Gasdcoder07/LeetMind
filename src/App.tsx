import { Fragment, useEffect, useMemo, useState } from "react";
import { AlertCircleIcon, RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { AddProblemDialog } from "@/components/AddProblemDialog";
import { clearFilters, Filters, hasActiveFilters } from "@/components/Filters";
import { ProblemList } from "@/components/ProblemList";
import { SearchPalette } from "@/components/SearchPalette";
import { SettingsDialog } from "@/components/SettingsDialog";
import { SyncButton } from "@/components/SyncButton";
import { StreakBadge } from "@/components/StreakBadge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useProblems, useProblemsChangedListener, useRetryMetadata, useSettings, useSyncNow, useSyncStatus } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { computeStats } from "@/lib/stats";
import { syncResultMessage } from "@/lib/sync";
import { dialogOpen, isTypingTarget } from "@/lib/keyboard";
import type { Problem, ProblemFilter } from "@/lib/types";
import { useHideSplash } from "@/hooks/useSplash";
import { WindowShell } from "@/components/WindowShell";

/** Número que, al cambiar, se funde con un blur suave (cambia su `key`); el texto de alrededor no se anima. */
const Count = ({ n }: { n: number }) => (
  <span key={n} className="inline-block animate-count-in">
    {n}
  </span>
);

export default function App() {
  useProblemsChangedListener();

  const [filter, setFilter] = useState<ProblemFilter>({ status: "todo", sort: "priority" });
  const [addOpen, setAddOpen] = useState(false);
  const { data: problems = [], isLoading, error, refetch, isFetching } = useProblems(filter);
  // Todos los problemas (sin filtros) para el contador del header y el resumen.
  const { data: all = [], isLoading: allLoading } = useProblems({ sort: "addedAt" });
  useHideSplash(!(isLoading || allLoading) || !!error);
  const stats = useMemo(() => computeStats(all), [all]);
  const retry = useRetryMetadata();
  const missing = problems.filter((p) => !p.metadataOk).length;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const { data: settings } = useSettings();
  const { data: syncStatus } = useSyncStatus();
  const syncNow = useSyncNow();

  const [searchOpen, setSearchOpen] = useState(false);
  /** Problema elegido en la paleta que la lista debe seleccionar (`n` distingue repeticiones). */
  const [reveal, setReveal] = useState<{ id: number; n: number } | null>(null);

  // «/» abre la paleta de búsqueda.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target) || dialogOpen()) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Selecciona en la lista el problema elegido; si los filtros lo ocultan, los ajusta. */
  const pick = (p: Problem) => {
    if (!problems.some((x) => x.id === p.id)) setFilter({ status: p.status, sort: filter.sort });
    setReveal({ id: p.id, n: Date.now() });
  };

  const hasFilters = hasActiveFilters(filter);
  const emptyHint = hasFilters
    ? "Nada coincide con los filtros."
    : filter.status === "todo"
      ? all.length === 0
        ? "Aún no tienes problemas. Añade el primero."
        : "No te queda nada pendiente."
      : "Aquí no hay nada todavía.";

  const statusTotal = filter.status ? stats.byStatus[filter.status] : all.length;
  const subtitle = hasFilters ? (
    <>
      <Count n={problems.length} /> de <Count n={statusTotal} />
    </>
  ) : (
    [
      { key: "todo", n: stats.byStatus.todo, one: "pendiente", many: "pendientes" },
      { key: "solved", n: stats.byStatus.solved, one: "resuelto", many: "resueltos" },
      ...(stats.byStatus.archived > 0 ? [{ key: "archived", n: stats.byStatus.archived, one: "archivado", many: "archivados" }] : []),
    ].map(({ key, n, one, many }, i) => (
      <Fragment key={key}>
        {i > 0 && " · "}
        <Count n={n} /> {n === 1 ? one : many}
      </Fragment>
    ))
  );

  return (
    <WindowShell>
      <div className="flex min-h-full flex-col gap-6 px-8 pt-10 pb-10 sm:px-[60px]">
        <header data-tauri-drag-region className="flex items-end justify-between gap-4">
          <div data-tauri-drag-region>
            <div data-tauri-drag-region className="flex items-center gap-3">
              <h1 data-tauri-drag-region className="text-4xl leading-tight font-bold">
                LeetMinder
              </h1>
              <StreakBadge streak={stats.streak} ready={!allLoading} />
            </div>
            <p data-tauri-drag-region className="mt-1 animate-blur-in text-base text-muted-foreground tabular-nums">
              {subtitle}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {missing > 0 && (
              <Button
                variant="outline"
                className="h-[46px] animate-blur-in rounded-pill border-0 bg-card px-4 shadow-soft"
                disabled={retry.isPending}
                onClick={() =>
                  retry.mutate(undefined, {
                    onSuccess: (n) => (n > 0 ? toast.success(`Metadatos completados: ${n}`) : toast.warning("LeetCode sigue sin responder")),
                    onError: (e) => toast.error(errorMessage(e)),
                  })
                }
                title="Volver a pedir título, dificultad y tags a LeetCode"
              >
                <RefreshCwIcon className={retry.isPending ? "animate-spin" : undefined} /> Reintentar metadatos ({missing})
              </Button>
            )}
            <SyncButton
              username={settings?.username ?? null}
              status={syncStatus}
              pending={syncNow.isPending}
              onConfigure={() => setSettingsOpen(true)}
              onSync={() =>
                syncNow.mutate(undefined, {
                  onSuccess: (n) => toast.success(syncResultMessage(n)),
                  onError: (e) => toast.error(errorMessage(e)),
                })
              }
            />
            <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={() => toast.success("Ajustes guardados")} />
            <ThemeToggle />
            <AddProblemDialog open={addOpen} onOpenChange={setAddOpen} />
          </div>
        </header>

        <Filters filter={filter} onChange={setFilter} />

        {error ? (
          <div role="alert" className="flex animate-blur-in items-center gap-3 rounded-pill bg-destructive/10 px-5 py-4 text-sm text-destructive">
            <AlertCircleIcon className="size-5 shrink-0" />
            <div className="flex-1">
              <div className="font-medium">No se pudieron cargar los problemas</div>
              <div className="text-destructive/80">{errorMessage(error)}</div>
            </div>
            <Button variant="outline" className="h-9 rounded-pill border-0 bg-card px-4 text-foreground shadow-soft" disabled={isFetching} onClick={() => refetch()}>
              <RefreshCwIcon className={isFetching ? "animate-spin" : undefined} /> Reintentar
            </Button>
          </div>
        ) : (
          <ProblemList
            problems={problems}
            isLoading={isLoading}
            statusFilter={filter.status}
            hasFilters={hasFilters}
            emptyHint={emptyHint}
            onClearFilters={() => setFilter(clearFilters(filter))}
            onAdd={() => setAddOpen(true)}
            onFilterTag={(tag) => setFilter({ ...filter, tag })}
            reveal={reveal}
          />
        )}

        <SearchPalette open={searchOpen} onOpenChange={setSearchOpen} problems={all} onPick={pick} />
        <Toaster position="bottom-right" richColors />
      </div>
    </WindowShell>
  );
}
