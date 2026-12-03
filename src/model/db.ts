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

type Db = IDBPDatabase<LifemaxDb>;

let dbPromise: Promise<Db> | null = null;

/**
 * Cached connection. The cache is dropped when opening fails and when the browser
 * terminates the connection (iOS can do that for backgrounded web apps), so the
 * next call opens a fresh one instead of failing until the app restarts.
 */
function db(): Promise<Db> {
  if (!dbPromise) {
    const forget = () => {
      if (dbPromise === p) dbPromise = null;
    };
    const p: Promise<Db> = openDB<LifemaxDb>(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore('exercises', { keyPath: 'id' });
        d.createObjectStore('templates', { keyPath: 'id' });
        d.createObjectStore('workouts', { keyPath: 'id' }).createIndex('startedAt', 'startedAt');
        d.createObjectStore('meta');
      },
      terminated: forget, // the connection's "close" event
    }).catch((err: unknown) => {
      forget();
      throw err;
    });
    dbPromise = p;
  }
  return dbPromise;
}

/** Errors a dead connection throws; worth one retry with a fresh connection. */
function isConnectionError(err: unknown): boolean {
  const name = err instanceof Error || err instanceof DOMException ? err.name : '';
  return name === 'InvalidStateError' || name === 'UnknownError';
}

/** Runs fn on the connection; on a dead connection retries once with a fresh one. */
async function withDb<T>(fn: (d: Db) => Promise<T>): Promise<T> {
  const p = db();
  try {
    return await fn(await p);
  } catch (err) {
    if (!isConnectionError(err)) throw err;
    if (dbPromise === p) dbPromise = null;
    return fn(await db());
  }
}

/** Closes the connection; the next call reopens it. Used by tests. */
export async function closeDb(): Promise<void> {
  if (!dbPromise) return;
  const p = dbPromise;
  dbPromise = null;
  try {
    (await p).close();
  } catch {
    // opening had failed: nothing to close
  }
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'de-CH');

export async function saveExercise(e: Exercise): Promise<void> {
  await withDb((d) => d.put('exercises', e));
}
/** Sorted by name. */
export async function listExercises(): Promise<Exercise[]> {
  return (await withDb((d) => d.getAll('exercises'))).sort(byName);
}
export async function deleteExercise(id: string): Promise<void> {
  await withDb((d) => d.delete('exercises', id));
}

export async function saveTemplate(t: Template): Promise<void> {
  await withDb((d) => d.put('templates', t));
}
/** Sorted by name. */
export async function listTemplates(): Promise<Template[]> {
  return (await withDb((d) => d.getAll('templates'))).sort(byName);
}
export async function deleteTemplate(id: string): Promise<void> {
  await withDb((d) => d.delete('templates', id));
}

export async function saveWorkout(w: Workout): Promise<void> {
  await withDb((d) => d.put('workouts', w));
}
/** Newest first. */
export async function listWorkouts(): Promise<Workout[]> {
  const all = await withDb((d) => d.getAllFromIndex('workouts', 'startedAt'));
  return all.reverse();
}
export async function getOpenWorkout(): Promise<Workout | null> {
  const open = (await listWorkouts()).find((w) => w.finishedAt === null);
  return open ?? null;
}

export async function getMeta(): Promise<Meta> {
  return (await withDb((d) => d.get('meta', META_KEY))) ?? { lastBackupAt: null };
}
export async function setMeta(m: Meta): Promise<void> {
  await withDb((d) => d.put('meta', m, META_KEY));
}

/** Replaces all data in a single transaction; any invalid record aborts and keeps the old data. */
export async function replaceAll(data: {
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  meta: Meta;
}): Promise<void> {
  // Only opening the transaction is retried on a dead connection, never a half-done replace.
  const tx = await withDb(async (d) =>
    d.transaction(['exercises', 'templates', 'workouts', 'meta'], 'readwrite'),
  );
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
