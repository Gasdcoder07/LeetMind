import { fireEvent, render, screen } from "@testing-library/react";
import { ProblemRow } from "./ProblemRow";
import type { Problem } from "@/lib/types";

const twoSum: Problem = {
  id: 1,
  slug: "two-sum",
  frontendId: "1",
  title: "Two Sum",
  difficulty: "Easy",
  isPaid: false,
  priority: 2,
  status: "todo",
  note: "usar hash map",
  source: "manual",
  addedAt: Math.floor(Date.now() / 1000),
  solvedAt: null,
  metadataOk: true,
  tags: [
    { slug: "array", name: "Array" },
    { slug: "hash-table", name: "Hash Table" },
  ],
};

function setup(p: Problem = twoSum) {
  const actions = {
    onToggleSolved: vi.fn(),
    onOpen: vi.fn(),
    onEdit: vi.fn(),
    onArchive: vi.fn(),
    onDelete: vi.fn(),
    onFilterTag: vi.fn(),
  };
  render(
    <ul>
      <ProblemRow problem={p} {...actions} />
    </ul>,
  );
  return actions;
}

describe("ProblemRow", () => {
  it("muestra «1. Two Sum · Easy · Array, Hash Table»", () => {
    setup();
    expect(screen.getByText("1. Two Sum")).toBeInTheDocument();
    expect(screen.getByText("Easy")).toBeInTheDocument();
    expect(screen.getByTestId("tags")).toHaveTextContent("ArrayHash Table");
    expect(screen.getByText("añadido ahora")).toBeInTheDocument();
    expect(screen.getByText("usar hash map")).toBeInTheDocument();
    expect(screen.getByLabelText("Prioridad alta")).toBeInTheDocument();
  });

  it("abre el problema al hacer clic en el título", () => {
    const a = setup();
    fireEvent.click(screen.getByText("1. Two Sum"));
    expect(a.onOpen).toHaveBeenCalledWith(twoSum);
  });

  it("el checkbox marca como resuelto", () => {
    const a = setup();
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar como resuelto" }));
    expect(a.onToggleSolved).toHaveBeenCalledWith(twoSum);
  });

  it("sin metadatos muestra el slug y un aviso", () => {
    setup({ ...twoSum, title: null, frontendId: null, difficulty: null, tags: [], metadataOk: false });
    expect(screen.getByText("two-sum")).toBeInTheDocument();
    expect(screen.getByText("sin metadatos")).toBeInTheDocument();
  });

  it("clic en un tag filtra por él", () => {
    const a = setup();
    fireEvent.click(screen.getByRole("button", { name: "Hash Table" }));
    expect(a.onFilterTag).toHaveBeenCalledWith("hash-table");
  });

  it("acciones rápidas: eliminar", () => {
    const a = setup();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(a.onDelete).toHaveBeenCalledWith(twoSum);
  });
});
