import { fireEvent, render, screen } from "@testing-library/react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { SettingsForm } from "./SettingsDialog";
import type { Settings } from "@/lib/types";

const defaults: Settings = {
  username: null,
  syncIntervalMin: 30,
  notifyEnabled: true,
  notifyTime: "09:00",
  notifyCount: 3,
  autostart: false,
};

function setup(props: Partial<React.ComponentProps<typeof SettingsForm>> = {}) {
  const onSubmit = vi.fn();
  render(
    <Dialog open>
      <DialogContent>
        <SettingsForm initial={defaults} pending={false} error={null} onSubmit={onSubmit} {...props} />
      </DialogContent>
    </Dialog>,
  );
  return onSubmit;
}

const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

describe("SettingsForm", () => {
  it("guarda el usuario recortado y conserva el resto de ajustes", () => {
    const onSubmit = setup();
    fireEvent.change(screen.getByLabelText("Usuario de LeetCode"), { target: { value: "  yo  " } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSubmit).toHaveBeenCalledWith({ ...defaults, username: "yo" });
  });

  it("un usuario vacío desactiva la sincronización", () => {
    const onSubmit = setup({ initial: { ...defaults, username: "yo" } });
    expect(screen.getByLabelText("Usuario de LeetCode")).toHaveValue("yo");
    fireEvent.change(screen.getByLabelText("Usuario de LeetCode"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSubmit).toHaveBeenCalledWith({ ...defaults, username: null });
  });

  it("guarda la notificación diaria y el autostart", () => {
    const onSubmit = setup();
    openTab("General");
    fireEvent.click(screen.getByRole("checkbox", { name: "Arrancar al iniciar sesión" }));
    openTab("Recordatorios");
    fireEvent.change(screen.getByLabelText("Hora"), { target: { value: "07:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSubmit).toHaveBeenCalledWith({ ...defaults, notifyTime: "07:30", autostart: true });
  });

  it("desactivar el recordatorio deshabilita la hora", () => {
    const onSubmit = setup();
    openTab("Recordatorios");
    expect(screen.getByLabelText("Hora")).toBeEnabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Recordatorio diario" }));
    expect(screen.getByLabelText("Hora")).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSubmit).toHaveBeenCalledWith({ ...defaults, notifyEnabled: false });
  });

  it("muestra el error del backend", () => {
    setup({ error: { kind: "invalid", message: "«a b» no parece un usuario de LeetCode" } });
    expect(screen.getByText("«a b» no parece un usuario de LeetCode")).toBeInTheDocument();
  });

  it("muestra la extensión en General y vuelve a Usuario si hay un error", () => {
    const onSubmit = vi.fn();
    const form = (error: unknown) => (
      <Dialog open>
        <DialogContent>
          <SettingsForm initial={defaults} pending={false} error={error} onSubmit={onSubmit}>
            <p>Sección de extensión</p>
          </SettingsForm>
        </DialogContent>
      </Dialog>
    );
    const { rerender } = render(form(null));
    // Los paneles inactivos siguen montados (para que el diálogo no cambie de tamaño), pero inertes.
    const general = () => screen.getByText("Sección de extensión").closest("[role=tabpanel]");
    const user = () => screen.getByLabelText("Usuario de LeetCode").closest("[role=tabpanel]");
    expect(general()).toHaveAttribute("inert");
    openTab("General");
    expect(general()).not.toHaveAttribute("inert");
    rerender(form({ kind: "invalid", message: "usuario inválido" }));
    expect(user()).not.toHaveAttribute("inert");
    expect(general()).toHaveAttribute("inert");
  });
});
