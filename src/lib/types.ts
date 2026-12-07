export type Status = "todo" | "solved" | "archived";
export type Difficulty = "Easy" | "Medium" | "Hard";
/** 0 baja, 1 media, 2 alta */
export type Priority = 0 | 1 | 2;
export type SortBy = "priority" | "addedAt" | "difficulty";

export interface Tag {
  slug: string;
  name: string;
}

export interface Problem {
  id: number;
  slug: string;
  frontendId: string | null;
  title: string | null;
  difficulty: Difficulty | null;
  isPaid: boolean;
  priority: Priority;
  status: Status;
  note: string | null;
  source: string | null;
  addedAt: number;
  solvedAt: number | null;
  metadataOk: boolean;
  tags: Tag[];
}

export interface ProblemFilter {
  status?: Status;
  difficulty?: Difficulty;
  tag?: string;
  priority?: Priority;
  search?: string;
  sort: SortBy;
}

export interface ProblemPatch {
  status?: Status;
  priority?: Priority;
  note?: string;
}

export interface AddProblemInput {
  input: string;
  priority: Priority;
  note?: string;
}

/** Ajustes guardados en Rust (`settings.rs`). */
export interface Settings {
  /** Username público de LeetCode; `null` desactiva la sincronización. */
  username: string | null;
  syncIntervalMin: number;
  notifyEnabled: boolean;
  /** Hora local "HH:MM". */
  notifyTime: string;
  /** Sugerencias por notificación (1 a 3). */
  notifyCount: number;
  autostart: boolean;
}

/** Datos para emparejar la extensión con la API local (`server.rs`). */
export interface PairingInfo {
  token: string;
  port: number;
  /** `false` si el puerto estaba ocupado al arrancar. */
  listening: boolean;
}

/** Resultado de `import_json` (RF15): el respaldo se fusiona por slug. */
export interface ImportSummary {
  /** Problemas nuevos. */
  added: number;
  /** Ya estaban y se completaron con datos del archivo. */
  merged: number;
  /** Ya estaban y no cambiaron. */
  unchanged: number;
}

/** Estado de la sincronización (`sync.rs`), emitido en el evento `sync-status`. */
export interface SyncStatus {
  running: boolean;
  lastAt: number | null;
  lastOkAt: number | null;
  lastError: string | null;
  lastSolved: number;
}

/** Error serializado desde Rust (`AppError`). */
export interface AppError {
  kind: "duplicate" | "invalid" | "not_found" | "unknown_problem" | "db" | "network" | "user_not_found" | "settings" | "notify" | "unauthorized" | "file";
  message: string;
}

export const PRIORITY_LABEL: Record<Priority, string> = { 0: "Baja", 1: "Media", 2: "Alta" };
export const STATUS_LABEL: Record<Status, string> = {
  todo: "Pendientes",
  solved: "Resueltos",
  archived: "Archivados",
};
export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  Easy: "Fácil",
  Medium: "Media",
  Hard: "Difícil",
};
