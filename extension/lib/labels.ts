import type { Status } from "./api";

export const PRIORITIES = [
  { value: 0, label: "Baja" },
  { value: 1, label: "Media" },
  { value: 2, label: "Alta" },
] as const;

export const STATUS_LABEL: Record<Status, string> = {
  todo: "Pendiente",
  solved: "Resuelto",
  archived: "Archivado",
};
