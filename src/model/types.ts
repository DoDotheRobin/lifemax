export type ExerciseKind = 'weight' | 'bodyweight' | 'run';
export interface StartValues { sets: number; reps: number; weightKg: number | null; }
export interface Exercise { id: string; name: string; kind: ExerciseKind; start?: StartValues; }
export interface Template { id: string; name: string; exerciseIds: string[]; }
export interface SetEntry {
  reps: number;
  weightKg: number | null; // null bei bodyweight
  /** Satz als erledigt markiert (R13). Optional, fehlt bei vorausgefüllten Sätzen. */
  done?: boolean;
}
export interface ExerciseLog { exerciseId: string; sets: SetEntry[]; }
export interface RunLog { exerciseId: string; distanceKm: number; durationSec: number; }
export interface Workout {
  id: string;
  startedAt: string;
  finishedAt: string | null; // ISO
  templateId: string | null;
  exercises: ExerciseLog[];
  runs: RunLog[];
}
export interface Meta { lastBackupAt: string | null; }
