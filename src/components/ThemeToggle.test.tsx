import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "next-themes";
import { ThemeToggle } from "./ThemeToggle";

const KEY = "leetminder-theme";

function setup() {
  render(
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey={KEY}>
      <ThemeToggle />
    </ThemeProvider>,
  );
}

async function choose(label: string) {
  fireEvent.click(screen.getByRole("button", { name: "Cambiar tema" }));
  fireEvent.click(await screen.findByRole("menuitemradio", { name: label }));
}

describe("ThemeToggle", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
  });

  it("aplica y guarda el tema elegido", async () => {
    setup();
    await choose("Oscuro");
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    expect(localStorage.getItem(KEY)).toBe("dark");

    await choose("Claro");
    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));
    expect(localStorage.getItem(KEY)).toBe("light");
  });

  it("muestra el tema actual en el título del botón", async () => {
    localStorage.setItem(KEY, "dark");
    setup();
    expect(await screen.findByTitle("Tema: Oscuro")).toBeInTheDocument();
  });
});
