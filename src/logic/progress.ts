import type { ExerciseKind, SetEntry, StartValues, Workout } from '../model/types';

const DAY_MS = 24 * 60 * 60 * 1000;

function finishedOldestFirst(workouts: Workout[]): Workout[] {
  return workouts
    .filter((w) => w.finishedAt !== null)
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
}

export function lastSetsFor(exerciseId: string, workouts: Workout[]): SetEntry[] | null {
  const finished = finishedOldestFirst(workouts);
  for (let i = finished.length - 1; i >= 0; i--) {
    const log = finished[i].exercises.find((e) => e.exerciseId === exerciseId && e.sets.length > 0);
    if (log) return log.sets.map((s) => ({ ...s }));
  }
  return null;
}

export function prefillSets(kind: ExerciseKind, last: SetEntry[] | null, start?: StartValues): SetEntry[] {
  if (last) return last.map((s) => ({ reps: s.reps, weightKg: s.weightKg }));
  if (start) {
    const weightKg = kind === 'bodyweight' ? null : start.weightKg;
    return Array.from({ length: start.sets }, () => ({ reps: start.reps, weightKg }));
  }
  const weightKg = kind === 'weight' ? 20 : null;
  return Array.from({ length: 3 }, () => ({ reps: 10, weightKg }));
}

export interface StrengthPoint {
  date: string;
  topKg: number | null;
  repsAtTop: number;
  totalKg: number;
  totalReps: number;
  score: number;
}

function strengthOf(sets: SetEntry[]): Omit<StrengthPoint, 'date'> {
  const weights = sets.filter((s) => s.weightKg !== null).map((s) => s.weightKg as number);
  const topKg = weights.length > 0 ? Math.max(...weights) : null;
  const repsAtTop = Math.max(...sets.filter((s) => topKg === null || s.weightKg === topKg).map((s) => s.reps));
  const totalKg = sets.reduce((sum, s) => sum + s.reps * (s.weightKg ?? 0), 0);
  const totalReps = sets.reduce((sum, s) => sum + s.reps, 0);
  const score = topKg === null ? repsAtTop : topKg * 1000 + Math.min(repsAtTop, 999);
  return { topKg, repsAtTop, totalKg, totalReps, score };
}

export function strengthSeries(exerciseId: string, workouts: Workout[]): StrengthPoint[] {
  const result: StrengthPoint[] = [];
  for (const w of finishedOldestFirst(workouts)) {
    const log = w.exercises.find((e) => e.exerciseId === exerciseId && e.sets.length > 0);
    if (!log) continue;
    result.push({ date: w.startedAt, ...strengthOf(log.sets) });
  }
  return result;
}

export function isStronger(now: SetEntry[], before: SetEntry[]): boolean {
  if (now.length === 0) return false;
  if (before.length === 0) return true;
  return strengthOf(now).score > strengthOf(before).score;
}

export function weightSeries(exerciseId: string, workouts: Workout[]): { date: string; value: number }[] {
  const result: { date: string; value: number }[] = [];
  for (const w of finishedOldestFirst(workouts)) {
    const log = w.exercises.find((e) => e.exerciseId === exerciseId && e.sets.length > 0);
    if (!log) continue;
    const weights = log.sets.filter((s) => s.weightKg !== null).map((s) => s.weightKg as number);
    const value = weights.length > 0 ? Math.max(...weights) : Math.max(...log.sets.map((s) => s.reps));
    result.push({ date: w.startedAt, value });
  }
  return result;
}

export function runSeries(
  exerciseId: string,
  workouts: Workout[],
): { date: string; distanceKm: number; durationSec: number; paceSecPerKm: number }[] {
  const result: { date: string; distanceKm: number; durationSec: number; paceSecPerKm: number }[] = [];
  for (const w of finishedOldestFirst(workouts)) {
    for (const r of w.runs) {
      if (r.exerciseId !== exerciseId || !(r.distanceKm > 0)) continue;
      result.push({
        date: w.startedAt,
        distanceKm: r.distanceKm,
        durationSec: r.durationSec,
        paceSecPerKm: r.durationSec / r.distanceKm,
      });
    }
  }
  return result;
}

export function stagnationHint(series: { date: string; value: number }[], today: Date): string | null {
  if (series.length < 3) return null;
  const last = series[series.length - 1].value;
  const previousMax = Math.max(...series.slice(0, -1).map((p) => p.value));
  if (last > previousMax) return 'Neuer Bestwert';

  // Longest suffix whose max equals its first element.
  let start = series.length - 1;
  let runningMax = -Infinity;
  for (let i = series.length - 1; i >= 0; i--) {
    runningMax = Math.max(runningMax, series[i].value);
    if (series[i].value === runningMax) start = i;
  }

  const length = series.length - start;
  if (length < 3) return null;
  const weeks = Math.floor((today.getTime() - Date.parse(series[start].date)) / (7 * DAY_MS));
  return weeks >= 3 ? `Seit ${weeks} Wochen gleich` : null;
}
