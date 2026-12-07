import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { BellIcon, ListOrderedIcon, SettingsIcon, SlidersHorizontalIcon, TimerIcon, UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDialogOrigin } from "@/hooks/useDialogOrigin";
import { useExportJson, useImportJson, usePairingInfo, useRegenerateToken, useSettings, useUpdateSettings } from "@/lib/api";
import { errorMessage, importSummaryText } from "@/lib/format";
import { cn } from "cn";
import type { Settings } from "@/lib/types";
import { SimpleSelect } from "./SimpleSelect";
import { NOTIFY_COUNT_OPTIONS, SYNC_INTERVAL_OPTIONS } from "./options";
import { PairingSection } from "./PairingSection";
import { BackupSection } from "./BackupSection";

interface ToggleProps {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Casilla con su texto; toda la fila es clicable. */
function Toggle({ id, label, hint, checked, onChange }: ToggleProps) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <Checkbox
        className="mt-0.5 size-[18px] rounded-[5px]"
        checked={checked}
        onCheckedChange={(c) => onChange(c)}
        aria-labelledby={`${id}-label`}
      />
      <span className="grid gap-0.5">
        <span id={`${id}-label`} className="text-sm font-medium leading-none">
          {label}
        </span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

type Tab = "user" | "reminders" | "general";

const TABS = [
  { value: "user", label: "Usuario", icon: UserIcon },
  { value: "reminders", label: "Recordatorios", icon: BellIcon },
  { value: "general", label: "General", icon: SlidersHorizontalIcon },
] as const;

interface PanelProps {
  value: Tab;
  active: Tab;
  children: ReactNode;
}

/**
 * Panel de una pestaña. Los tres paneles quedan montados y apilados en la misma celda
 * del grid: el diálogo mide siempre lo que el más alto y no cambia de tamaño (ni se
 * recentra) al cambiar de pestaña. Los inactivos solo se ocultan con opacidad e `inert`.
 */
function Panel({ value, active, children }: PanelProps) {
  const on = value === active;
  return (
    <div
      role="tabpanel"
      aria-label={TABS.find((t) => t.value === value)?.label}
      aria-hidden={!on}
      inert={!on}
      className={cn(
        "col-start-1 row-start-1 grid content-start gap-4 transition-opacity duration-200",
        on ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    >
      {children}
    </div>
  );
}

interface FormProps {
  initial: Settings;
  pending: boolean;
  error: unknown;
  onSubmit: (s: Settings) => void;
  /** Secciones que no dependen de «Guardar» (p. ej. el token de la extensión). */
  children?: ReactNode;
}

/** Formulario de Ajustes. Es independiente de Tauri para poder probarlo. */
export function SettingsForm({ initial, pending, error, onSubmit, children }: FormProps) {
  const [username, setUsername] = useState(initial.username ?? "");
  const [interval, setInterval] = useState(initial.syncIntervalMin);
  const [notifyEnabled, setNotifyEnabled] = useState(initial.notifyEnabled);
  const [notifyTime, setNotifyTime] = useState(initial.notifyTime);
  const [notifyCount, setNotifyCount] = useState(initial.notifyCount);
  const [autostart, setAutostart] = useState(initial.autostart);
  const [tab, setTab] = useState<Tab>("user");

  // Los errores del backend vienen del usuario de LeetCode: se muestra su pestaña.
  useEffect(() => {
    if (error) setTab("user");
  }, [error]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      ...initial,
      username: username.trim() || null,
      syncIntervalMin: interval,
      notifyEnabled,
      notifyTime,
      notifyCount,
      autostart,
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Ajustes</DialogTitle>
      </DialogHeader>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="gap-4">
        <TabsList variant="line" className="h-auto! gap-1 p-0">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              aria-label={label}
              title={label}
              className="size-9! flex-none rounded-full p-0 text-muted-foreground transition-[color,scale] duration-200 after:hidden hover:scale-110 active:scale-95 active:duration-75 data-active:text-primary! dark:data-active:text-primary! [&_svg]:size-5!"
            >
              <Icon aria-hidden strokeWidth={2.25} />
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="grid">

          <Panel value="user" active={tab}>
            <p className="text-xs text-muted-foreground">
              Con tu usuario de LeetCode, los pendientes que resuelvas se marcan solos. Solo se leen tus envíos públicos.
            </p>
            <div className="grid gap-2">
              <Label htmlFor="settings-username">Usuario de LeetCode</Label>
              <Input
                id="settings-username"
                autoFocus
                placeholder="tu-usuario o leetcode.com/u/tu-usuario"
                className="dark:bg-transparent"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                aria-invalid={!!error}
              />
            </div>
            <div className="grid gap-2">
              <Label>Sincronizar cada</Label>
              <SimpleSelect
                ariaLabel="Intervalo de sincronización"
                icon={TimerIcon}
                className="dark:bg-transparent"
                value={String(interval)}
                onChange={(v) => setInterval(Number(v))}
                options={SYNC_INTERVAL_OPTIONS}
              />
            </div>
          </Panel>
  
          <Panel value="reminders" active={tab}>
            <Toggle
              id="settings-notify"
              label="Recordatorio diario"
              hint="Una notificación con los pendientes más prioritarios."
              checked={notifyEnabled}
              onChange={setNotifyEnabled}
            />
            <fieldset disabled={!notifyEnabled} className="grid grid-cols-2 gap-3 transition-opacity disabled:opacity-50">
              <div className="grid gap-2">
                <Label htmlFor="settings-notify-time">Hora</Label>
                <Input
                  id="settings-notify-time"
                  type="time"
                  required
                  className="dark:bg-transparent"
                  value={notifyTime}
                  onChange={(e) => setNotifyTime(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label>Sugerencias</Label>
                <SimpleSelect
                  ariaLabel="Número de sugerencias"
                  icon={ListOrderedIcon}
                  className="dark:bg-transparent"
                  value={String(notifyCount)}
                  onChange={(v) => setNotifyCount(Number(v))}
                  options={NOTIFY_COUNT_OPTIONS}
                />
              </div>
            </fieldset>
          </Panel>
  
          <Panel value="general" active={tab}>
            <Toggle
              id="settings-autostart"
              label="Arrancar al iniciar sesión"
              hint="LeetMinder se abre oculto en la bandeja."
              checked={autostart}
              onChange={setAutostart}
            />
            {children && <div className="grid gap-4 border-t pt-4">{children}</div>}
          </Panel>
        </div>
      </Tabs>

      {!!error && <p className="animate-blur-in text-sm text-destructive">{errorMessage(error)}</p>}

      <DialogFooter className="mx-0 mb-0 rounded-none border-t-0 bg-transparent p-0 pt-2">
        <Button type="submit" className="h-10 rounded-pill px-5" disabled={pending}>
          <span key={String(pending)} className="animate-blur-in">
            {pending ? "Guardando…" : "Guardar"}
          </span>
        </Button>
      </DialogFooter>
    </form>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Tras guardar (p. ej. para avisar con un toast). */
  onSaved?: (s: Settings) => void;
}

/** Botón de engranaje + diálogo de Ajustes. */
export function SettingsDialog({ open, onOpenChange: setOpen, onSaved }: Props) {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const { data: pairing } = usePairingInfo(open);
  const regenerate = useRegenerateToken();
  const exportJson = useExportJson();
  const importJson = useImportJson();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const origin = useDialogOrigin(open, () => buttonRef.current);

  return (
    <>
      <Button
        ref={buttonRef}
        variant="ghost"
        aria-label="Ajustes"
        title="Ajustes"
        onClick={() => setOpen(true)}
        className="size-[46px] rounded-pill p-0 hover:bg-transparent dark:hover:bg-transparent [&_svg:not([class*='size-'])]:size-5"
      >
        <SettingsIcon />
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) update.reset();
        }}
      >
        <DialogContent className="origin-dialog max-h-[calc(100vh-2rem)] overflow-y-auto" style={origin}>
          {settings && (
            <SettingsForm
              // Al reabrir, el formulario parte de lo guardado.
              key={String(open)}
              initial={settings}
              pending={update.isPending}
              error={update.error}
              onSubmit={(s) =>
                update.mutate(s, {
                  onSuccess: (saved) => {
                    setOpen(false);
                    onSaved?.(saved);
                  },
                })
              }
            >
              <BackupSection
                exporting={exportJson.isPending}
                importing={importJson.isPending}
                onExport={() =>
                  exportJson.mutate(undefined, {
                    onSuccess: (n) => {
                      if (n !== null) toast.success(`Respaldo guardado: ${n} ${n === 1 ? "problema" : "problemas"}.`);
                    },
                    onError: (e) => toast.error(errorMessage(e)),
                  })
                }
                onImport={() =>
                  importJson.mutate(undefined, {
                    onSuccess: (summary) => {
                      if (summary) toast.success(importSummaryText(summary));
                    },
                    onError: (e) => toast.error(errorMessage(e)),
                  })
                }
              />
              {pairing && (
                <PairingSection
                  info={pairing}
                  regenerating={regenerate.isPending}
                  onCopy={(token) =>
                    navigator.clipboard.writeText(token).then(
                      () => toast.success("Token copiado"),
                      () => toast.error("No se pudo copiar el token"),
                    )
                  }
                  onRegenerate={() =>
                    regenerate.mutate(undefined, {
                      onSuccess: () => toast.success("Token regenerado"),
                      onError: (e) => toast.error(errorMessage(e)),
                    })
                  }
                />
              )}
            </SettingsForm>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
