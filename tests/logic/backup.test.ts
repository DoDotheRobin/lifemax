import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { backupDue, exportData, parseBackup } from '../../src/logic/backup';
import {
  closeDb,
  getMeta,
  listExercises,
  listTemplates,
  listWorkouts,
  replaceAll,
  saveExercise,
  saveTemplate,
  saveWorkout,
} from '../../src/model/db';
import type { Workout } from '../../src/model/types';

const workout: Workout = {
  id: 'w1',
  startedAt: '2026-01-01T10:00:00.000Z',
  finishedAt: '2026-01-01T11:00:00.000Z',
  templateId: 't1',
  exercises: [{ exerciseId: 'e1', sets: [{ reps: 8, weightKg: 62.5, done: true }] }],
  runs: [{ exerciseId: 'e2', distanceKm: 5, durationSec: 1500 }],
};

beforeEach(async () => {
  await closeDb();
  globalThis.indexedDB = new IDBFactory();
});

async function seed() {
  await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
  await saveExercise({ id: 'e2', name: 'Lauf', kind: 'run' });
  await saveTemplate({ id: 't1', name: 'Push', exerciseIds: ['e1'] });
  await saveWorkout(workout);
}

describe('backup', () => {
  it('export then parseBackup round-trips all data', async () => {
    await seed();
    const json = await exportData();
    const parsed = parseBackup(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.exercises).toEqual(await listExercises());
    expect(parsed.data.templates).toEqual(await listTemplates());
    expect(parsed.data.workouts).toEqual([workout]);
    expect(parsed.data.meta.lastBackupAt).not.toBeNull();
    expect((await getMeta()).lastBackupAt).toBe(parsed.data.meta.lastBackupAt);
    expect(JSON.parse(json).version).toBe(1);
  });

  it('parseBackup rejects non-JSON with message "Diese Datei ist kein Lifemax Backup."', () => {
    for (const bad of ['hallo', '', '[1,2]', 'null', '42']) {
      expect(parseBackup(bad)).toEqual({ ok: false, message: 'Diese Datei ist kein Lifemax Backup.' });
    }
  });

  it('parseBackup rejects wrong version or missing fields', async () => {
    await seed();
    const good = JSON.parse(await exportData());
    const variants: unknown[] = [
      { ...good, version: 2 },
      { ...good, exercises: undefined },
      { ...good, meta: undefined },
      { ...good, exercises: [{ id: 'x', name: 'A', kind: 'swim' }] },
      { ...good, workouts: [{ ...workout, startedAt: 'gestern' }] },
      { ...good, workouts: [{ ...workout, exercises: [{ exerciseId: 'e1', sets: [{ reps: -1, weightKg: 5 }] }] }] },
      { ...good, workouts: [{ ...workout, exercises: [{ exerciseId: 'e1', sets: [{ reps: 5, weightKg: 5, done: 'ja' }] }] }] },
      { ...good, templates: [{ id: 't', name: 'x', exerciseIds: [3] }] },
    ];
    for (const v of variants) {
      const r = parseBackup(JSON.stringify(v));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toBe('Dieses Backup ist unvollständig oder beschädigt. Es wurde nichts geändert.');
    }
  });

  it('replaceAll with parsed data restores a backup', async () => {
    await seed();
    const json = await exportData();
    await replaceAll({ exercises: [], templates: [], workouts: [], meta: { lastBackupAt: null } });
    const r = parseBackup(json);
    if (!r.ok) throw new Error('expected ok');
    await replaceAll(r.data);
    expect(await listWorkouts()).toEqual([workout]);
  });

  it('backupDue is true when lastBackupAt is null or 31 days ago, false at 29 days', () => {
    const today = new Date('2026-06-30T12:00:00.000Z');
    const ago = (d: number) => new Date(today.getTime() - d * 86400000).toISOString();
    expect(backupDue({ lastBackupAt: null }, today)).toBe(true);
    expect(backupDue({ lastBackupAt: ago(31) }, today)).toBe(true);
    expect(backupDue({ lastBackupAt: ago(29) }, today)).toBe(false);
  });

  describe('Exercise.start', () => {
    const backupWith = (exercise: unknown) =>
      JSON.stringify({
        version: 1,
        exercises: [exercise],
        templates: [],
        workouts: [],
        meta: { lastBackupAt: null },
      });
    const base = { id: 'e1', name: 'Bank', kind: 'weight' };

    it('accepts an exercise without start', () => {
      expect(parseBackup(backupWith(base)).ok).toBe(true);
    });
    it('accepts and keeps a valid start', () => {
      const start = { sets: 3, reps: 10, weightKg: 20 };
      const r = parseBackup(backupWith({ ...base, start }));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.data.exercises[0].start).toEqual(start);
    });
    it('accepts start with null weight', () => {
      expect(parseBackup(backupWith({ ...base, start: { sets: 3, reps: 10, weightKg: null } })).ok).toBe(true);
    });
    it('rejects a broken start', () => {
      expect(parseBackup(backupWith({ ...base, start: { sets: '3', reps: 10, weightKg: 20 } })).ok).toBe(false);
      expect(parseBackup(backupWith({ ...base, start: { sets: 0, reps: 10, weightKg: 20 } })).ok).toBe(false);
      expect(parseBackup(backupWith({ ...base, start: { sets: 2.5, reps: 10, weightKg: 20 } })).ok).toBe(false);
      expect(parseBackup(backupWith({ ...base, start: { sets: 3, reps: 10, weightKg: -1 } })).ok).toBe(false);
    });
  });
});
