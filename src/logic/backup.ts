import { getMeta, listExercises, listTemplates, listWorkouts, setMeta } from '../model/db';
import type { Exercise, Meta, Template, Workout } from '../model/types';

export interface BackupData {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  meta: Meta;
}

export const NOT_A_BACKUP = 'Diese Datei ist kein Lifemax Backup.';
export const DAMAGED_BACKUP = 'Dieses Backup ist unvollständig oder beschädigt. Es wurde nichts geändert.';

const DAY_MS = 24 * 60 * 60 * 1000;

/** R11: sets lastBackupAt first, then serialises, so the file itself carries the new date. */
export async function exportData(): Promise<string> {
  const exportedAt = new Date().toISOString();
  await setMeta({ lastBackupAt: exportedAt });
  const [exercises, templates, workouts, meta] = await Promise.all([
    listExercises(),
    listTemplates(),
    listWorkouts(),
    getMeta(),
  ]);
  return JSON.stringify({ version: 1, exportedAt, exercises, templates, workouts, meta });
}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isIso = (v: unknown): v is string => isStr(v) && !Number.isNaN(Date.parse(v));
const isIsoOrNull = (v: unknown): boolean => v === null || isIso(v);
const isArr = (v: unknown, each: (x: unknown) => boolean): boolean => Array.isArray(v) && v.every(each);

const isStart = (v: unknown): boolean =>
  v === undefined ||
  (isRec(v) &&
    isNum(v.sets) &&
    v.sets >= 1 &&
    Number.isInteger(v.sets) &&
    isNum(v.reps) &&
    (v.weightKg === null || isNum(v.weightKg)));
const isExercise = (v: unknown): boolean =>
  isRec(v) &&
  isStr(v.id) &&
  isStr(v.name) &&
  (v.kind === 'weight' || v.kind === 'bodyweight' || v.kind === 'run') &&
  isStart(v.start);
const isTemplate = (v: unknown): boolean =>
  isRec(v) && isStr(v.id) && isStr(v.name) && isArr(v.exerciseIds, isStr);
const isSet = (v: unknown): boolean =>
  isRec(v) &&
  isNum(v.reps) &&
  (v.weightKg === null || isNum(v.weightKg)) &&
  (v.done === undefined || typeof v.done === 'boolean');
const isExerciseLog = (v: unknown): boolean => isRec(v) && isStr(v.exerciseId) && isArr(v.sets, isSet);
const isRunLog = (v: unknown): boolean =>
  isRec(v) && isStr(v.exerciseId) && isNum(v.distanceKm) && isNum(v.durationSec);
const isWorkout = (v: unknown): boolean =>
  isRec(v) &&
  isStr(v.id) &&
  isIso(v.startedAt) &&
  isIsoOrNull(v.finishedAt) &&
  (v.templateId === null || isStr(v.templateId)) &&
  isArr(v.exercises, isExerciseLog) &&
  isArr(v.runs, isRunLog);
const isMeta = (v: unknown): boolean => isRec(v) && isIsoOrNull(v.lastBackupAt);

export function parseBackup(json: string): { ok: true; data: BackupData } | { ok: false; message: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, message: NOT_A_BACKUP };
  }
  if (!isRec(raw)) return { ok: false, message: NOT_A_BACKUP };
  if (
    raw.version !== 1 ||
    !isArr(raw.exercises, isExercise) ||
    !isArr(raw.templates, isTemplate) ||
    !isArr(raw.workouts, isWorkout) ||
    !isMeta(raw.meta)
  ) {
    return { ok: false, message: DAMAGED_BACKUP };
  }
  return {
    ok: true,
    data: {
      exercises: raw.exercises as Exercise[],
      templates: raw.templates as Template[],
      workouts: raw.workouts as Workout[],
      meta: raw.meta as Meta,
    },
  };
}

/** Hint text for the start screen; null for a brand-new user (no finished workout yet). */
export function backupHintText(meta: Meta, workouts: Workout[], today: Date): string | null {
  if (meta.lastBackupAt === null) {
    return workouts.some((w) => w.finishedAt !== null) ? 'Noch kein Backup gespeichert' : null;
  }
  return backupDue(meta, today) ? 'Letztes Backup vor über 30 Tagen' : null;
}

/** True when no backup exists or the last one is older than 30 days. */
export function backupDue(meta: Meta, today: Date): boolean {
  if (meta.lastBackupAt === null) return true;
  const last = Date.parse(meta.lastBackupAt);
  if (Number.isNaN(last)) return true;
  return today.getTime() - last > 30 * DAY_MS;
}
