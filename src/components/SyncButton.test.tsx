import { fireEvent, render, screen } from "@testing-library/react";
import { SyncButton } from "./SyncButton";
import type { SyncStatus } from "@/lib/types";

const idle: SyncStatus = { running: false, lastAt: null, lastOkAt: null, lastError: null, lastSolved: 0 };

function setup(props: Partial<React.ComponentProps<typeof SyncButton>> = {}) {
  const handlers = { onSync: vi.fn(), onConfigure: vi.fn() };
  render(<SyncButton username="yo" status={idle} pending={false} {...handlers} {...props} />);
  return handlers;
}

describe("SyncButton", () => {
  it("sincroniza al hacer clic", () => {
    const h = setup();
    fireEvent.click(screen.getByRole("button", { name: "Sincronizar ahora" }));
    expect(h.onSync).toHaveBeenCalled();
    expect(h.onConfigure).not.toHaveBeenCalled();
  });

  it("sin usuario abre los ajustes", () => {
    const h = setup({ username: null });
    fireEvent.click(screen.getByRole("button", { name: "Configurar sincronización" }));
    expect(h.onConfigure).toHaveBeenCalled();
    expect(h.onSync).not.toHaveBeenCalled();
  });

  it("se deshabilita mientras sincroniza", () => {
    setup({ status: { ...idle, running: true } });
    expect(screen.getByRole("button", { name: "Sincronizar ahora" })).toBeDisabled();
  });

  it("marca el error de la última sincronización", () => {
    setup({ status: { ...idle, lastError: "sin red" } });
    expect(screen.getByTestId("sync-error-dot")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sincronizar ahora" })).toHaveAttribute("title", expect.stringContaining("sin red"));
  });
});
