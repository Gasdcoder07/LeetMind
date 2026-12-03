import { useEffect, useRef, useState } from "react";
import { FlagIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useDialogOrigin } from "@/hooks/useDialogOrigin";
import { useAddProblem } from "@/lib/api";
import { SHORTCUTS } from "@/lib/shortcuts";
import { errorMessage } from "@/lib/format";
import type { Priority } from "@/lib/types";
import { SimpleSelect } from "./SimpleSelect";
import { PRIORITY_OPTIONS } from "./options";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddProblemDialog({ open, onOpenChange: setOpen }: Props) {
  const [url, setUrl] = useState("");
  const [priority, setPriority] = useState<Priority>(1);
  const [note, setNote] = useState("");
  const add = useAddProblem();
  const buttonRef = useRef<HTMLButtonElement>(null);
  // El modal "sale" del botón + (ver .origin-dialog en index.css).
  const origin = useDialogOrigin(open, () => buttonRef.current);

  // Ctrl+N abre el diálogo (ver SHORTCUTS.add).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  const reset = () => {
    setUrl("");
    setPriority(1);
    setNote("");
    add.reset();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    add.mutate(
      { input: url, priority, note: note.trim() || undefined },
      {
        onSuccess: () => {
          setOpen(false);
          reset();
        },
      },
    );
  };

  return (
    <>
      <Button
        ref={buttonRef}
        onClick={() => setOpen(true)}
        title={SHORTCUTS.add.description}
        aria-label={SHORTCUTS.add.description}
        aria-keyshortcuts={SHORTCUTS.add.aria}
        className="size-[46px] rounded-full p-0 shadow-soft [&_svg:not([class*='size-'])]:size-5"
      >
        <PlusIcon strokeWidth={2.5} />
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) reset();
        }}
      >
        <DialogContent className="origin-dialog" style={origin}>
          <form onSubmit={submit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Nuevo problema</DialogTitle>
            </DialogHeader>

            <div className="grid gap-2">
              <Label htmlFor="add-url">URL</Label>
              <Input
                id="add-url"
                autoFocus
                className="dark:bg-transparent"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                aria-invalid={add.isError}
              />
              {add.isError && <p className="animate-blur-in text-sm text-destructive">{errorMessage(add.error)}</p>}
            </div>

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
              <Label htmlFor="add-note">Nota</Label>
              <Textarea
                id="add-note"
                className="dark:bg-transparent"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <DialogFooter className="mx-0 mb-0 rounded-none border-t-0 bg-transparent p-0 pt-2">
              <Button type="submit" className="h-10 rounded-pill px-5" disabled={add.isPending || !url.trim()}>
                <span key={String(add.isPending)} className="animate-blur-in">
                  {add.isPending ? "Guardando…" : "Guardar"}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
