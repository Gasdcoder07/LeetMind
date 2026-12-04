import { useState } from "react";
import { CopyIcon, RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PairingInfo } from "@/lib/types";

interface Props {
  info: PairingInfo;
  regenerating: boolean;
  onCopy: (token: string) => void;
  onRegenerate: () => void;
}

/** Token para emparejar la extensión del navegador con la API local (Fase 3). */
export function PairingSection({ info, regenerating, onCopy, onRegenerate }: Props) {
  // Regenerar invalida la extensión emparejada: se pide una segunda pulsación.
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="grid gap-2">
      <Label htmlFor="settings-token">Extensión del navegador</Label>
      <p className="text-xs text-muted-foreground">Pega este token en las opciones de la extensión para que pueda agregar problemas.</p>
      <div className="flex gap-2">
        <Input id="settings-token" readOnly value={info.token} className="font-mono text-xs dark:bg-transparent" onFocus={(e) => e.target.select()} />
        <Button type="button" variant="outline" aria-label="Copiar token" title="Copiar token" onClick={() => onCopy(info.token)}>
          <CopyIcon />
        </Button>
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted-foreground">La extensión tendrá que volver a emparejarse.</span>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={regenerating}
            onClick={() => {
              onRegenerate();
              setConfirming(false);
            }}
          >
            Regenerar
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            Cancelar
          </Button>
        </div>
      ) : (
        <Button type="button" size="sm" variant="ghost" className="justify-self-start" onClick={() => setConfirming(true)}>
          <RefreshCwIcon />
          Regenerar token
        </Button>
      )}
      {!info.listening && (
        <p className="text-xs text-destructive">El puerto {info.port} está ocupado; la extensión no podrá conectarse.</p>
      )}
    </div>
  );
}
