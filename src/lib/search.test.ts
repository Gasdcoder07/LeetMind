import { matchRange, searchProblems } from "./search";
import type { Problem } from "./types";

const mk = (id: number, frontendId: string | null, title: string | null, slug: string): Problem => ({
  id,
  slug,
  frontendId,
  title,
  difficulty: null,
  isPaid: false,
  priority: 1,
  status: "todo",
  note: null,
  source: null,
  addedAt: 0,
  solvedAt: null,
  metadataOk: !!title,
  tags: [],
});

const problems = [
  mk(1, "1", "Two Sum", "two-sum"),
  mk(2, "15", "3Sum", "3sum"),
  mk(3, "167", "Two Sum II - Input Array Is Sorted", "two-sum-ii-input-array-is-sorted"),
  mk(4, "121", "Best Time to Buy and Sell Stock", "best-time-to-buy-and-sell-stock"),
  mk(5, null, null, "maximum-subarray"),
  mk(6, "200", "Número de islas", "number-of-islands"),
];

const ids = (q: string, limit?: number) => searchProblems(problems, q, limit).map((p) => p.id);

describe("searchProblems", () => {
  it("consulta vacía no devuelve nada", () => {
    expect(ids("")).toEqual([]);
    expect(ids("   ")).toEqual([]);
  });

  it("número exacto, con o sin #", () => {
    expect(ids("15")[0]).toBe(2);
    expect(ids("#121")).toEqual([4]);
    expect(ids("#12")).toEqual([]);
  });

  it("ordena: empieza por > palabra que empieza por > contiene", () => {
    expect(ids("sum")).toEqual([1, 3, 2]);
    expect(ids("two")).toEqual([1, 3]);
  });

  it("ignora acentos y mayúsculas", () => {
    expect(ids("NUMERO")).toEqual([6]);
    expect(ids("número")).toEqual([6]);
  });

  it("busca en el slug si no hay título", () => {
    expect(ids("subarray")).toEqual([5]);
  });

  it("respeta el límite", () => {
    expect(ids("s", 2)).toHaveLength(2);
  });
});

describe("matchRange", () => {
  it("encuentra la coincidencia sin acentos", () => {
    expect(matchRange("Número de islas", "numero")).toEqual([0, 6]);
    expect(matchRange("Two Sum", "sum")).toEqual([4, 7]);
    expect(matchRange("Two Sum", "xyz")).toBeNull();
  });
});
