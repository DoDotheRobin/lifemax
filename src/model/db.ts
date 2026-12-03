import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Exercise, Meta, Template, Workout } from './types';

interface LifemaxDb extends DBSchema {
  exercises: { key: string; value: Exercise };
  templates: { key: string; value: Template };
  workouts: { key: string; value: Workout; indexes: { startedAt: string } };
  meta: { key: string; value: Meta };
}

const DB_NAME = 'lifemax';
const META_KEY = 'meta';

let dbPromise: Promise<IDBPDatabase<LifemaxDb>> | null = null;

function db(): Promise<IDBPDatabase<LifemaxDb>> {
  if (!dbPromise) {
    dbPromise = openDB<LifemaxDb>(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore('exercises', { keyPath: 'id' });
        d.createObjectStore('templates', { keyPath: 'id' });
        d.createObjectStore('workouts', { keyPath: 'id' }).createIndex('startedAt', 'startedAt');
        d.createObjectStore('meta');
      },
    });
  }
  return dbPromise;
}

/** Closes the connection; the next call reopens it. Used by tests. */
export async function closeDb(): Promise<void> {
  if (!dbPromise) return;
  const p = dbPromise;
  dbPromise = null;
  (await p).close();
}

export async function saveExercise(e: Exercise): Promise<void> {
  await (await db()).put('exercises', e);
}
export async function listExercises(): Promise<Exercise[]> {
  return (await db()).getAll('exercises');
}
export async function deleteExercise(id: string): Promise<void> {
  await (await db()).delete('exercises', id);
}

export async function saveTemplate(t: Template): Promise<void> {
  await (await db()).put('templates', t);
}
export async function listTemplates(): Promise<Template[]> {
  return (await db()).getAll('templates');
}
export async function deleteTemplate(id: string): Promise<void> {
  await (await db()).delete('templates', id);
}

export async function saveWorkout(w: Workout): Promise<void> {
  await (await db()).put('workouts', w);
}
/** Newest first. */
export async function listWorkouts(): Promise<Workout[]> {
  const all = await (await db()).getAllFromIndex('workouts', 'startedAt');
  return all.reverse();
}
export async function getOpenWorkout(): Promise<Workout | null> {
  const open = (await listWorkouts()).find((w) => w.finishedAt === null);
  return open ?? null;
}

export async function getMeta(): Promise<Meta> {
  return (await (await db()).get('meta', META_KEY)) ?? { lastBackupAt: null };
}
export async function setMeta(m: Meta): Promise<void> {
  await (await db()).put('meta', m, META_KEY);
}

/** Replaces all data in a single transaction; any invalid record aborts and keeps the old data. */
export async function replaceAll(data: {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  meta: Meta;
}): Promise<void> {
  const d = await db();
  const tx = d.transaction(['exercises', 'templates', 'workouts', 'meta'], 'readwrite');
  try {
    await Promise.all([
      tx.objectStore('exercises').clear(),
      tx.objectStore('templates').clear(),
      tx.objectStore('workouts').clear(),
      tx.objectStore('meta').clear(),
    ]);
    for (const e of data.exercises) await tx.objectStore('exercises').put(e);
    for (const t of data.templates) await tx.objectStore('templates').put(t);
    for (const w of data.workouts) await tx.objectStore('workouts').put(w);
    await tx.objectStore('meta').put(data.meta, META_KEY);
    await tx.done;
  } catch (err) {
    try {
      tx.abort();
    } catch {
      // transaction already finished or aborted
    }
    await tx.done.catch(() => undefined);
    throw err;
  }
}
