import { DownloadIcon, UploadIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface Props {
  exporting: boolean;
  importing: boolean;
  onExport: () => void;
  onImport: () => void;
}

/** Exportar e importar la lista en JSON (RF15). */
export function BackupSection({ exporting, importing, onExport, onImport }: Props) {
  const busy = exporting || importing;
  return (
    <div className="grid gap-2">
      <Label>Respaldo</Label>
      <p className="text-xs text-muted-foreground">
        Guarda tu lista en un archivo JSON. Al importar se suman los problemas nuevos y, en los que ya tienes, solo se
        completa lo que falte: nada se sobrescribe.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onExport}>
          <DownloadIcon />
          {exporting ? "Exportando…" : "Exportar"}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onImport}>
          <UploadIcon />
          {importing ? "Importando…" : "Importar"}
        </Button>
      </div>
    </div>
  );
}
