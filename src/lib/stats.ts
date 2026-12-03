import type { Difficulty, Problem, Status } from "./types";

export interface Stats {
  byStatus: Record<Status, number>;
  /** Pendientes por dificultad (los que no tienen metadatos van en `unknown`). */
  todoByDifficulty: Record<Difficulty | "unknown", number>;
  solvedThisWeek: number;
  /** Días seguidos con al menos un problema resuelto, terminando hoy o ayer. */
  streak: number;
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function computeStats(all: Problem[], now = Date.now()): Stats {
  const byStatus: Record<Status, number> = { todo: 0, solved: 0, archived: 0 };
  const todoByDifficulty: Stats["todoByDifficulty"] = { Easy: 0, Medium: 0, Hard: 0, unknown: 0 };
  const solvedDays = new Set<string>();
  const weekAgo = now / 1000 - 7 * 86400;
  let solvedThisWeek = 0;

  for (const p of all) {
    byStatus[p.status]++;
    if (p.status === "todo") todoByDifficulty[p.difficulty ?? "unknown"]++;
    if (p.solvedAt) {
      solvedDays.add(dayKey(new Date(p.solvedAt * 1000)));
      if (p.status === "solved" && p.solvedAt >= weekAgo) solvedThisWeek++;
    }
  }

  const day = new Date(now);
  if (!solvedDays.has(dayKey(day))) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (solvedDays.has(dayKey(day))) {
    streak++;
    day.setDate(day.getDate() - 1);
  }

  return { byStatus, todoByDifficulty, solvedThisWeek, streak };
}
