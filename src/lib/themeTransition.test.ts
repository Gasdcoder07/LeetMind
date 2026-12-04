import { maxRadius, resolveDark, switchTheme } from "./themeTransition";

describe("themeTransition", () => {
  beforeEach(() => {
    document.documentElement.className = "";
  });

  it("resolveDark distingue claro, oscuro y sistema", () => {
    expect(resolveDark("dark")).toBe(true);
    expect(resolveDark("light")).toBe(false);
    // El polyfill de matchMedia de los tests responde siempre false.
    expect(resolveDark("system")).toBe(false);
  });

  it("maxRadius llega a la esquina más lejana", () => {
    expect(maxRadius(0, 0, 3, 4)).toBe(5);
    expect(maxRadius(3, 4, 3, 4)).toBe(5);
    expect(maxRadius(1, 1, 4, 5)).toBe(5);
  });

  it("sin View Transitions cambia el tema directamente", () => {
    const setTheme = vi.fn();
    switchTheme("dark", setTheme, { x: 10, y: 10 });
    expect(setTheme).toHaveBeenCalledWith("dark");
  });

  it("no anima si el aspecto no cambia", () => {
    const start = vi.fn();
    Object.assign(document, { startViewTransition: start });
    document.documentElement.classList.add("dark");
    const setTheme = vi.fn();
    switchTheme("dark", setTheme, { x: 0, y: 0 });
    expect(setTheme).toHaveBeenCalledWith("dark");
    expect(start).not.toHaveBeenCalled();
    delete (document as { startViewTransition?: unknown }).startViewTransition;
  });
});
