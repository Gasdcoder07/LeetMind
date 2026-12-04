import { fireEvent, render, screen } from "@testing-library/react";
import { PairingSection } from "./PairingSection";
import type { PairingInfo } from "@/lib/types";

const info: PairingInfo = { token: "a".repeat(64), port: 27412, listening: true };

function setup(props: Partial<React.ComponentProps<typeof PairingSection>> = {}) {
  const onCopy = vi.fn();
  const onRegenerate = vi.fn();
  render(<PairingSection info={info} regenerating={false} onCopy={onCopy} onRegenerate={onRegenerate} {...props} />);
  return { onCopy, onRegenerate };
}

describe("PairingSection", () => {
  it("muestra el token y lo copia", () => {
    const { onCopy } = setup();
    expect(screen.getByLabelText("Extensión del navegador")).toHaveValue(info.token);
    fireEvent.click(screen.getByRole("button", { name: "Copiar token" }));
    expect(onCopy).toHaveBeenCalledWith(info.token);
  });

  it("regenerar pide confirmación", () => {
    const { onRegenerate } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Regenerar token" }));
    expect(onRegenerate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    fireEvent.click(screen.getByRole("button", { name: "Regenerar token" }));
    fireEvent.click(screen.getByRole("button", { name: "Regenerar" }));
    expect(onRegenerate).toHaveBeenCalledOnce();
  });

  it("avisa si el puerto está ocupado", () => {
    setup({ info: { ...info, listening: false } });
    expect(screen.getByText("El puerto 27412 está ocupado; la extensión no podrá conectarse.")).toBeInTheDocument();
  });

  it("sin aviso si la API escucha", () => {
    setup();
    expect(screen.queryByText(/está ocupado/)).not.toBeInTheDocument();
  });
});
