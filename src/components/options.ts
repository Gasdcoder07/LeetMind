import type { Option } from "./SimpleSelect";
import { DIFFICULTY_LABEL, PRIORITY_LABEL, STATUS_LABEL, type Difficulty, type Priority, type Status } from "@/lib/types";

export const ALL = "all";

export const PRIORITY_OPTIONS: Option[] = ([2, 1, 0] as Priority[]).map((p) => ({
  value: String(p),
  label: PRIORITY_LABEL[p],
}));

export const STATUS_OPTIONS: Option[] = [
  ...(["todo", "solved", "archived"] as Status[]).map((s) => ({ value: s, label: STATUS_LABEL[s] })),
  { value: ALL, label: "Todos" },
];

export const DIFFICULTY_OPTIONS: Option[] = [
  { value: ALL, label: "Todas" },
  ...(["Easy", "Medium", "Hard"] as Difficulty[]).map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] })),
];

export const SORT_OPTIONS: Option[] = [
  { value: "priority", label: "Por prioridad" },
  { value: "addedAt", label: "Más recientes" },
  { value: "difficulty", label: "Por dificultad" },
];

export const SYNC_INTERVAL_OPTIONS: Option[] = [15, 30, 60, 120].map((m) => ({
  value: String(m),
  label: m < 60 ? `${m} minutos` : m === 60 ? "1 hora" : `${m / 60} horas`,
}));

export const NOTIFY_COUNT_OPTIONS: Option[] = [1, 2, 3].map((n) => ({
  value: String(n),
  label: n === 1 ? "1 problema" : `${n} problemas`,
}));
