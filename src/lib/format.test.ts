import { backupFileName, errorMessage, importSummaryText, problemLabel, problemUrl, relativeTime } from "./format";

describe("format", () => {
  it("problemLabel usa número y título, o el slug sin metadatos", () => {
    expect(problemLabel({ frontendId: "1", title: "Two Sum", slug: "two-sum" })).toBe("1. Two Sum");
    expect(problemLabel({ frontendId: null, title: null, slug: "two-sum" })).toBe("two-sum");
  });

  it("problemUrl", () => {
    expect(problemUrl("two-sum")).toBe("https://leetcode.com/problems/two-sum/");
  });

  it("errorMessage entiende el AppError de Rust", () => {
    expect(errorMessage({ kind: "duplicate", message: "ya está" })).toBe("ya está");
    expect(errorMessage("boom")).toBe("boom");
    expect(errorMessage(42)).toBe("Error desconocido");
  });

  it("relativeTime", () => {
    const now = 1_700_000_000_000;
    expect(relativeTime(now / 1000 - 2 * 86400, now)).toBe("anteayer");
    expect(relativeTime(now / 1000 - 3 * 3600, now)).toBe("hace 3 horas");
  });

  it("importSummaryText", () => {
    expect(importSummaryText({ added: 2, merged: 1, unchanged: 0 })).toBe("Importado: 2 nuevos, 1 completado.");
    expect(importSummaryText({ added: 1, merged: 0, unchanged: 3 })).toBe("Importado: 1 nuevo, 3 sin cambios.");
    expect(importSummaryText({ added: 0, merged: 0, unchanged: 4 })).toBe("Nada que importar: ya tenías todos esos problemas.");
    expect(importSummaryText({ added: 0, merged: 0, unchanged: 0 })).toBe("El respaldo está vacío.");
  });

  it("backupFileName usa la fecha local", () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe("leetminder-2026-01-05.json");
  });
});
