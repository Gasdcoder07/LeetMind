import { syncResultMessage, syncTitle } from "./sync";
import type { SyncStatus } from "./types";

const NOW = Date.UTC(2026, 0, 10, 12, 0, 0);
const base: SyncStatus = { running: false, lastAt: null, lastOkAt: null, lastError: null, lastSolved: 0 };

describe("syncTitle", () => {
  it("invita a configurar si no hay usuario", () => {
    expect(syncTitle(null, base, NOW)).toMatch(/Configura tu usuario/);
  });

  it("muestra la última sincronización", () => {
    const t = syncTitle("yo", { ...base, lastOkAt: NOW / 1000 - 300 }, NOW);
    expect(t).toContain("@yo");
    expect(t).toContain("hace 5 minutos");
  });

  it("muestra el error y la última sincronización buena", () => {
    const t = syncTitle("yo", { ...base, lastError: "sin red", lastOkAt: NOW / 1000 - 7200 }, NOW);
    expect(t).toContain("Error: sin red");
    expect(t).toContain("hace 2 horas");
  });

  it("indica si nunca se sincronizó o si está en curso", () => {
    expect(syncTitle("yo", base, NOW)).toContain("Aún no se ha sincronizado");
    expect(syncTitle("yo", { ...base, running: true }, NOW)).toMatch(/^Sincronizando/);
  });
});

describe("syncResultMessage", () => {
  it("pluraliza", () => {
    expect(syncResultMessage(0)).toMatch(/Todo al día/);
    expect(syncResultMessage(1)).toBe("1 problema marcado como resuelto");
    expect(syncResultMessage(3)).toBe("3 problemas marcados como resueltos");
  });
});
