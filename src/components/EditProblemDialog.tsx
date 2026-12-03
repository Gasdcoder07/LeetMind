import { FlagIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useDialogOrigin } from "@/hooks/useDialogOrigin";
import { useUpdateProblem } from "@/lib/api";
import { errorMessage, problemLabel } from "@/lib/format";
import type { Priority, Problem } from "@/lib/types";
import { SimpleSelect } from "./SimpleSelect";
import { PRIORITY_OPTIONS } from "./options";

interface Props {
  problem: Problem | null;
  onClose: () => void;
  /** Elemento desde el que "sale" el modal (el lápiz de la fila). */
  getAnchor?: () => Element | null | undefined;
}

export function EditProblemDialog({ problem, onClose, getAnchor }: Props) {
  const [priority, setPriority] = useState<Priority>(1);
  const [note, setNote] = useState("");
  // Último problema mostrado: mantiene el título durante la animación de cierre.
  const [shown, setShown] = useState<Problem | null>(problem);
  const update = useUpdateProblem();
  const open = problem !== null;
  const origin = useDialogOrigin(open, getAnchor);

  useEffect(() => {
    if (problem) {
      setShown(problem);
      setPriority(problem.priority);
      setNote(problem.note ?? "");
    }
  }, [problem]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!problem) return;
    update.mutate(
      { id: problem.id, patch: { priority, note } },
      { onSuccess: onClose, onError: (err) => toast.error(errorMessage(err)) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="origin-dialog" style={origin}>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle className="pr-8">{shown ? problemLabel(shown) : ""}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Label>Prioridad</Label>
            <SimpleSelect
              ariaLabel="Prioridad"
              icon={FlagIcon}
              className="dark:bg-transparent"
              value={String(priority)}
              onChange={(v) => setPriority(Number(v) as Priority)}
              options={PRIORITY_OPTIONS}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-note">Nota</Label>
            <Textarea id="edit-note" autoFocus className="dark:bg-transparent" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <DialogFooter className="mx-0 mb-0 rounded-none border-t-0 bg-transparent p-0 pt-2">
            <Button type="submit" className="h-10 rounded-pill px-5" disabled={update.isPending}>
              <span key={String(update.isPending)} className="animate-blur-in">
                {update.isPending ? "Guardando…" : "Guardar"}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
