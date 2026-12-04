import { CloudSyncIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { syncTitle } from "@/lib/sync";
import type { SyncStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  username: string | null;
  status: SyncStatus | undefined;
  /** Hay una sincronización manual en curso. */
  pending: boolean;
  onSync: () => void;
  /** Sin usuario configurado, el botón abre Ajustes. */
  onConfigure: () => void;
}

/** Botón «Sincronizar ahora» con el estado de la última sincronización (RF11). */
export function SyncButton({ username, status, pending, onSync, onConfigure }: Props) {
  const running = pending || !!status?.running;
  const failed = !running && !!status?.lastError;
  const title = syncTitle(username, status);

  return (
    <Button
      variant="ghost"
      aria-label={username ? "Sincronizar ahora" : "Configurar sincronización"}
      title={title}
      disabled={running}
      onClick={username ? onSync : onConfigure}
      className="relative size-[46px] rounded-pill p-0 hover:bg-transparent dark:hover:bg-transparent [&_svg:not([class*='size-'])]:size-5"
    >
      <CloudSyncIcon className={cn(running && "animate-pulse", !username && "opacity-50")} />
      {failed && (
        <span
          data-testid="sync-error-dot"
          aria-hidden
          className="absolute top-2.5 right-2.5 size-2 animate-blur-in rounded-full bg-destructive"
        />
      )}
    </Button>
  );
}
