import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { switchTheme } from "@/lib/themeTransition";

const OPTIONS = [
  { value: "light", label: "Claro", Icon: SunIcon },
  { value: "dark", label: "Oscuro", Icon: MoonIcon },
  { value: "system", label: "Sistema", Icon: MonitorIcon },
] as const;

/** Selector de tema (Claro / Oscuro / Sistema), persistido por next-themes. El
 * cambio se anima con switchTheme (círculo que crece desde el botón). */
export function ThemeToggle() {
  const { theme = "system", setTheme } = useTheme();
  const current = OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2];
  const triggerRef = useRef<HTMLButtonElement>(null);

  // El círculo del nuevo tema crece desde el centro del botón.
  function choose(next: string) {
    const rect = triggerRef.current?.getBoundingClientRect();
    const origin = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : { x: window.innerWidth, y: 0 };
    // flushSync: el icono nuevo tiene que estar en el DOM cuando se captura el
    // estado nuevo de la transición, si no el botón muestra el icono viejo.
    switchTheme(next, (t) => flushSync(() => setTheme(t)), origin);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={triggerRef}
        render={
          <Button
            variant="ghost"
            aria-label="Cambiar tema"
            title={`Tema: ${current.label}`}
            className="size-[46px] rounded-pill p-0 hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent [&_svg:not([class*='size-'])]:size-5"
          />
        }
      >
        <current.Icon key={current.value} className="theme-icon" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-36">
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => choose(v as string)}>
          {OPTIONS.map(({ value, label, Icon }) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              <Icon /> {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
