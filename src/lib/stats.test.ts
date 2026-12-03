import { computeStats } from "./stats";
import type { Problem } from "./types";

const base: Problem = {
  id: 1,
  slug: "x",
  frontendId: "1",
  title: "X",
  difficulty: "Easy",
  isPaid: false,
  priority: 1,
  status: "todo",
  note: null,
  source: null,
  addedAt: 0,
  solvedAt: null,
  metadataOk: true,
  tags: [],
};

describe("computeStats", () => {
  const now = new Date(2026, 11, 1, 12).getTime();
  const daysAgo = (n: number) => Math.floor(now / 1000) - n * 86400;

  it("cuenta por estado y dificultad", () => {
    const s = computeStats(
      [
        base,
        { ...base, id: 2, difficulty: "Hard" },
        { ...base, id: 3, difficulty: null },
        { ...base, id: 4, status: "archived" },
      ],
      now,
    );
    expect(s.byStatus).toEqual({ todo: 3, solved: 0, archived: 1 });
    expect(s.todoByDifficulty).toEqual({ Easy: 1, Medium: 0, Hard: 1, unknown: 1 });
  });

  it("racha y resueltos de la semana", () => {
    const solved = (id: number, d: number): Problem => ({ ...base, id, status: "solved", solvedAt: daysAgo(d) });
    const s = computeStats([solved(1, 0), solved(2, 1), solved(3, 2), solved(4, 10)], now);
    expect(s.streak).toBe(3);
    expect(s.solvedThisWeek).toBe(3);
  });

  it("la racha sigue viva si hoy aún no se resolvió nada", () => {
    const s = computeStats([{ ...base, status: "solved", solvedAt: daysAgo(1) }], now);
    expect(s.streak).toBe(1);
  });

  it("sin resueltos recientes la racha es 0", () => {
    const s = computeStats([{ ...base, status: "solved", solvedAt: daysAgo(3) }], now);
    expect(s.streak).toBe(0);
  });
});
