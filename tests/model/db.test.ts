import 'fake-indexeddb/auto';
import { forceCloseDatabase, IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  closeDb,
  getMeta,
  getOpenWorkout,
  listExercises,
  listTemplates,
  listWorkouts,
  replaceAll,
  saveExercise,
  saveTemplate,
  saveWorkout,
  setMeta,
} from '../../src/model/db';
import type { Exercise, Template, Workout } from '../../src/model/types';

function workout(id: string, startedAt: string, finishedAt: string | null): Workout {
  return { id, startedAt, finishedAt, templateId: null, exercises: [], runs: [] };
}

beforeEach(async () => {
  await closeDb();
  globalThis.indexedDB = new IDBFactory();
});

describe('db', () => {
  it('saves and lists exercises', async () => {
    const e: Exercise = { id: 'e1', name: 'Bankdrücken', kind: 'weight' };
    await saveExercise(e);
    expect(await listExercises()).toEqual([e]);
  });

  it('listWorkouts returns newest first', async () => {
    await saveWorkout(workout('a', '2026-01-01T10:00:00.000Z', '2026-01-01T11:00:00.000Z'));
    await saveWorkout(workout('c', '2026-03-01T10:00:00.000Z', '2026-03-01T11:00:00.000Z'));
    await saveWorkout(workout('b', '2026-02-01T10:00:00.000Z', '2026-02-01T11:00:00.000Z'));
    expect((await listWorkouts()).map((w) => w.id)).toEqual(['c', 'b', 'a']);
  });

  it('getOpenWorkout returns the unfinished workout after reopening the db', async () => {
    expect(await getOpenWorkout()).toBeNull();
    await saveWorkout(workout('done', '2026-01-01T10:00:00.000Z', '2026-01-01T11:00:00.000Z'));
    await saveWorkout(workout('open', '2026-02-01T10:00:00.000Z', null));
    await closeDb();
    const open = await getOpenWorkout();
    expect(open?.id).toBe('open');
    expect(open?.finishedAt).toBeNull();
  });

  it('getMeta defaults and persists', async () => {
    expect(await getMeta()).toEqual({ lastBackupAt: null });
    await setMeta({ lastBackupAt: '2026-01-01T00:00:00.000Z' });
    expect(await getMeta()).toEqual({ lastBackupAt: '2026-01-01T00:00:00.000Z' });
  });

  it('replaceAll replaces everything', async () => {
    await saveExercise({ id: 'old', name: 'Alt', kind: 'weight' });
    const t: Template = { id: 't1', name: 'Push', exerciseIds: ['n1'] };
    await replaceAll({
      exercises: [{ id: 'n1', name: 'Neu', kind: 'bodyweight' }],
      templates: [t],
      workouts: [workout('w1', '2026-01-01T10:00:00.000Z', null)],
      meta: { lastBackupAt: '2026-05-05T00:00:00.000Z' },
    });
    expect((await listExercises()).map((e) => e.id)).toEqual(['n1']);
    expect(await listTemplates()).toEqual([t]);
    expect((await listWorkouts()).map((w) => w.id)).toEqual(['w1']);
    expect((await getMeta()).lastBackupAt).toBe('2026-05-05T00:00:00.000Z');
  });

  it('replaceAll is atomic', async () => {
    const oldEx: Exercise = { id: 'old', name: 'Alt', kind: 'weight' };
    await saveExercise(oldEx);
    await saveTemplate({ id: 'ot', name: 'Alt', exerciseIds: [] });
    await saveWorkout(workout('ow', '2026-01-01T10:00:00.000Z', null));
    await setMeta({ lastBackupAt: '2026-01-01T00:00:00.000Z' });

    const bad = { name: 'ohne id', kind: 'weight' } as unknown as Exercise;
    await expect(
      replaceAll({
        exercises: [{ id: 'n1', name: 'Neu', kind: 'weight' }, bad],
        templates: [],
        workouts: [],
        meta: { lastBackupAt: null },
      }),
    ).rejects.toBeDefined();

    expect(await listExercises()).toEqual([oldEx]);
    expect((await listTemplates()).map((t) => t.id)).toEqual(['ot']);
    expect((await listWorkouts()).map((w) => w.id)).toEqual(['ow']);
    expect((await getMeta()).lastBackupAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('lists templates and exercises sorted by name (de-CH)', async () => {
    for (const [id, name] of [['1', 'Zug'], ['2', 'Übungen'], ['3', 'Arme'], ['4', 'Oberkörper']]) {
      await saveTemplate({ id, name, exerciseIds: [] });
      await saveExercise({ id, name, kind: 'weight' });
    }
    expect((await listTemplates()).map((t) => t.name)).toEqual(['Arme', 'Oberkörper', 'Übungen', 'Zug']);
    expect((await listExercises()).map((e) => e.name)).toEqual(['Arme', 'Oberkörper', 'Übungen', 'Zug']);
  });
});

describe('db reconnect (iOS can drop connections)', () => {
  /** Records every raw connection opened through the current factory. */
  function captureConnections(): IDBDatabase[] {
    const factory = new IDBFactory();
    const opened: IDBDatabase[] = [];
    const realOpen = factory.open.bind(factory);
    factory.open = (name: string, version?: number) => {
      const req = realOpen(name, version);
      req.addEventListener('success', () => opened.push(req.result));
      return req;
    };
    globalThis.indexedDB = factory;
    return opened;
  }

  it('saveWorkout succeeds after the connection was closed underneath', async () => {
    const opened = captureConnections();
    await saveWorkout(workout('a', '2026-01-01T10:00:00.000Z', null));
    expect(opened).toHaveLength(1);
    opened[0].close(); // no "close" event: the cached connection is now unusable
    await saveWorkout(workout('b', '2026-02-01T10:00:00.000Z', null));
    expect((await listWorkouts()).map((w) => w.id)).toEqual(['b', 'a']);
    expect(opened).toHaveLength(2);
  });

  it('opens a fresh connection after the browser terminated it', async () => {
    const opened = captureConnections();
    await saveWorkout(workout('a', '2026-01-01T10:00:00.000Z', null));
    // fires the connection's "close" event, like iOS dropping it
    forceCloseDatabase(opened[0] as unknown as Parameters<typeof forceCloseDatabase>[0]);
    await saveWorkout(workout('b', '2026-02-01T10:00:00.000Z', null));
    expect((await listWorkouts()).map((w) => w.id)).toEqual(['b', 'a']);
    expect(opened).toHaveLength(2);
  });

  it('retries opening after a failed open', async () => {
    // A newer database version makes openDB(…, 1) reject with VersionError.
    const factory = globalThis.indexedDB;
    await new Promise<void>((resolve, reject) => {
      const req = factory.open('lifemax', 2);
      req.onsuccess = () => {
        req.result.close();
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
    await expect(listExercises()).rejects.toBeDefined();
    await new Promise<void>((resolve, reject) => {
      const req = factory.deleteDatabase('lifemax');
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    expect((await listExercises()).map((e) => e.id)).toEqual(['e1']);
  });
});
