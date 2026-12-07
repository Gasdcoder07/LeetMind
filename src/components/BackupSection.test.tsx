import { fireEvent, render, screen } from "@testing-library/react";
import { BackupSection } from "./BackupSection";

function setup(props: Partial<React.ComponentProps<typeof BackupSection>> = {}) {
  const onExport = vi.fn();
  const onImport = vi.fn();
  render(<BackupSection exporting={false} importing={false} onExport={onExport} onImport={onImport} {...props} />);
  return { onExport, onImport };
}

describe("BackupSection", () => {
  it("exporta e importa", () => {
    const { onExport, onImport } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Exportar" }));
    fireEvent.click(screen.getByRole("button", { name: "Importar" }));
    expect(onExport).toHaveBeenCalledOnce();
    expect(onImport).toHaveBeenCalledOnce();
  });

  it("mientras trabaja, desactiva ambos botones", () => {
    setup({ importing: true });
    expect(screen.getByRole("button", { name: "Importando…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Exportar" })).toBeDisabled();
  });
});
