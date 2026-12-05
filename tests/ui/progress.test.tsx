import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/ui/App';
import { backupFileName } from '../../src/ui/Settings';
import {
  closeDb,
  getMeta,
  listExercises,
  listWorkouts,
  saveExercise,
  saveWorkout,
  setMeta,
} from '../../src/model/db';
import type { Workout } from '../../src/model/types';

const DAY = 86400000;
const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString();

function weightWorkout(id: string, daysAgo: number, kg: number): Workout {
  return {
    id,
    startedAt: iso(daysAgo),
    finishedAt: iso(daysAgo),
    templateId: null,
    exercises: [{ exerciseId: 'e1', sets: [{ reps: 8, weightKg: kg }] }],
    runs: [],
  };
}

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(async () => {
  await closeDb();
  globalThis.indexedDB = new IDBFactory();
});

afterEach(() => {
  cleanup();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  vi.restoreAllMocks();
  delete (navigator as unknown as Record<string, unknown>).share;
  delete (navigator as unknown as Record<string, unknown>).canShare;
});

function nav(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

async function seedWeight() {
  await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
  await saveWorkout(weightWorkout('w1', 20, 57.5));
  await saveWorkout(weightWorkout('w2', 10, 62.5));
  await saveWorkout(weightWorkout('w3', 3, 60));
}

describe('progress', () => {
  it('progress view shows best value as text, not only as chart', async () => {
    await seedWeight();
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    fireEvent.click(await screen.findByRole('button', { name: 'Bankdrücken' }));
    expect(await screen.findByText('Bestwert: 62,5 kg × 8')).toBeTruthy();
    expect(screen.getByText('Letzter Wert: 60 kg × 8')).toBeTruthy();
    const chart = screen.getAllByRole('img')[0];
    expect(chart.getAttribute('aria-label')).toBe('Verlauf Bankdrücken Gewicht, 3 Trainings, Bestwert 62,5 kg');
    // visible labels in the chart for best and last value
    const texts = Array.from(chart.querySelectorAll('text')).map((t) => t.textContent);
    expect(texts).toEqual(['62,5 kg', '60 kg']);
    expect(Number(chart.querySelector('polyline')!.getAttribute('stroke-width'))).toBeGreaterThanOrEqual(4);
    expect(chart.querySelector('rect')).not.toBeNull(); // best point is a square
    // back to list
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(await screen.findByRole('button', { name: 'Bankdrücken' })).toBeTruthy();
  });

  it('shows the stagnation hint above the values', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    for (const [i, d] of [40, 33, 26, 5].entries()) await saveWorkout(weightWorkout(`w${i}`, d, 60));
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    fireEvent.click(await screen.findByRole('button', { name: 'Bankdrücken' }));
    expect(await screen.findByText(/^Seit \d+ Wochen gleich$/)).toBeTruthy();
  });

  function setsWorkout(id: string, daysAgo: number, sets: [number, number][]): Workout {
    return {
      id,
      startedAt: iso(daysAgo),
      finishedAt: iso(daysAgo),
      templateId: null,
      exercises: [{ exerciseId: 'e1', sets: sets.map(([reps, weightKg]) => ({ reps, weightKg })) }],
      runs: [],
    };
  }

  it('shows weight, reps at top weight and total charts with hint', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveWorkout(setsWorkout('a', 14, [[6, 60], [6, 60], [6, 60]]));
    await saveWorkout(setsWorkout('b', 7, [[6, 60], [6, 60], [6, 60]]));
    await saveWorkout(setsWorkout('c', 1, [[8, 60], [8, 60], [8, 60]]));
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    fireEvent.click(await screen.findByRole('button', { name: 'Bankdrücken' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Gewicht' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Wiederholungen beim schwersten Gewicht' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Gesamt gestemmt' })).toBeTruthy();
    expect(screen.getAllByRole('img')).toHaveLength(3);
    expect(screen.getByText('Neuer Bestwert')).toBeTruthy();
    expect(screen.getByText('Bestwert: 60 kg × 8')).toBeTruthy();
    const total = screen.getAllByRole('img')[2];
    expect(total.getAttribute('aria-label')).toBe('Verlauf Bankdrücken Gesamt gestemmt, 3 Trainings, Höchstwert 1440 kg');
  });

  it('shows three charts and no hint for a single weight workout', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveWorkout(setsWorkout('a', 1, [[8, 60], [7, 60]]));
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    fireEvent.click(await screen.findByRole('button', { name: 'Bankdrücken' }));
    await screen.findByRole('heading', { level: 2, name: 'Gewicht' });
    expect(screen.getAllByRole('img')).toHaveLength(3);
    expect(screen.queryByText(/Neuer Bestwert|Seit \d+ Wochen/)).toBeNull();
    expect(screen.getAllByRole('img')[2].getAttribute('aria-label')).toContain('Höchstwert 900 kg');
  });

  it('shows run detail with best time, last time, pace and no hint', async () => {
    await saveExercise({ id: 'r1', name: 'Lauf 5 km', kind: 'run' });
    const run = (id: string, d: number, sec: number): Workout => ({
      id,
      startedAt: iso(d),
      finishedAt: iso(d),
      templateId: null,
      exercises: [],
      runs: [{ exerciseId: 'r1', distanceKm: 5, durationSec: sec }],
    });
    await saveWorkout(run('a', 30, 1450));
    await saveWorkout(run('b', 20, 1500));
    await saveWorkout(run('c', 10, 1500));
    await saveWorkout(run('d', 2, 1500));
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    fireEvent.click(await screen.findByRole('button', { name: 'Lauf 5 km' }));
    expect(await screen.findByText('Bestzeit: 24:10')).toBeTruthy();
    expect(screen.getByText('Letzte Zeit: 25:00')).toBeTruthy();
    expect(screen.getByText('Tempo: 5:00 /km')).toBeTruthy();
    expect(screen.queryByText(/Seit \d+ Wochen/)).toBeNull();
    const chart = screen.getByRole('img');
    expect(chart.getAttribute('aria-label')).toBe('Verlauf Lauf 5 km, 4 Trainings, Bestzeit 24:10');
  });

  it('works with a single data point and bodyweight reps', async () => {
    await saveExercise({ id: 'b1', name: 'Klimmzüge', kind: 'bodyweight' });
    await saveWorkout({
      id: 'x',
      startedAt: iso(1),
      finishedAt: iso(1),
      templateId: null,
      exercises: [{ exerciseId: 'b1', sets: [{ reps: 6, weightKg: null }, { reps: 8, weightKg: null }] }],
      runs: [],
    });
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    fireEvent.click(await screen.findByRole('button', { name: 'Klimmzüge' }));
    expect(await screen.findByText('Bestwert: 8 Wdh')).toBeTruthy();
    expect(screen.getByText('Letzter Wert: 8 Wdh')).toBeTruthy();
    expect(screen.getAllByRole('img')[0].getAttribute('aria-label')).toBe(
      'Verlauf Klimmzüge Wiederholungen, 1 Training, Bestwert 8 Wdh',
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Wiederholungen' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Wiederholungen insgesamt' })).toBeTruthy();
    expect(screen.getAllByRole('img')).toHaveLength(2);
    expect(screen.queryByText(/Neuer Bestwert|Seit \d+ Wochen/)).toBeNull();
  });

  it('lists only exercises with finished data and shows a neutral empty state', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveExercise({ id: 'e2', name: 'Kniebeuge', kind: 'weight' });
    await saveWorkout({ ...weightWorkout('w1', 5, 50), finishedAt: null });
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    await screen.findByText(/nach dem ersten beendeten Training|sobald du ein Training beendet hast/);
    expect(screen.queryByRole('button', { name: 'Bankdrücken' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kniebeuge' })).toBeNull();
  });
});

describe('backup screen', () => {
  async function openBackup() {
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Backup');
    await screen.findByRole('button', { name: 'Daten sichern' });
  }

  it('file name uses the local date', () => {
    expect(backupFileName(new Date(2026, 0, 5, 23, 59))).toBe('lifemax-backup-2026-01-05.json');
  });

  it('shares the backup file via the share sheet and records the date', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share, canShare: () => true });
    await openBackup();
    nav('Daten sichern');
    await screen.findByText('Backup gespeichert');
    expect(share).toHaveBeenCalledTimes(1);
    const file = share.mock.calls[0][0].files[0] as File;
    expect(file.name).toMatch(/^lifemax-backup-\d{4}-\d{2}-\d{2}\.json$/);
    expect(file.type).toBe('application/json');
    expect((await getMeta()).lastBackupAt).not.toBeNull();
  });

  it('cancelling the share sheet restores the previous lastBackupAt', async () => {
    await setMeta({ lastBackupAt: '2026-01-01T00:00:00.000Z' });
    const abort = Object.assign(new Error('cancelled'), { name: 'AbortError' });
    const share = vi.fn().mockRejectedValue(abort);
    Object.assign(navigator, { share, canShare: () => true });
    await openBackup();
    nav('Daten sichern');
    // the date is advanced first (R11) and only then restored after the cancel
    await waitFor(() => expect(share).toHaveBeenCalled());
    await waitFor(async () => expect((await getMeta()).lastBackupAt).toBe('2026-01-01T00:00:00.000Z'));
    expect(screen.queryByText('Backup gespeichert')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('falls back to a download without the share API', async () => {
    const create = vi.fn().mockReturnValue('blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await openBackup();
    nav('Daten sichern');
    await screen.findByText('Backup gespeichert');
    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect((await getMeta()).lastBackupAt).not.toBeNull();
    await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:x'), { timeout: 3000 });
  });

  it('after a failed share (not cancelled) offers a retry button that shares again', async () => {
    await setMeta({ lastBackupAt: '2026-01-01T00:00:00.000Z' });
    const denied = Object.assign(new Error('needs gesture'), { name: 'NotAllowedError' });
    const share = vi.fn().mockRejectedValueOnce(denied).mockResolvedValueOnce(undefined);
    Object.assign(navigator, { share, canShare: () => true });
    await openBackup();
    nav('Daten sichern');
    const retry = await screen.findByRole('button', { name: 'Backup-Datei teilen' });
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(async () => expect((await getMeta()).lastBackupAt).toBe('2026-01-01T00:00:00.000Z'));
    const firstFile = share.mock.calls[0][0].files[0] as File;
    fireEvent.click(retry);
    // share is called synchronously in the click handler
    expect(share).toHaveBeenCalledTimes(2);
    expect(share.mock.calls[1][0].files[0]).toBe(firstFile);
    await screen.findByText('Backup gespeichert');
    expect(screen.queryByRole('button', { name: 'Backup-Datei teilen' })).toBeNull();
    expect((await getMeta()).lastBackupAt).not.toBe('2026-01-01T00:00:00.000Z');
  });

  it('uses the download fallback when the retry share fails again', async () => {
    const denied = Object.assign(new Error('needs gesture'), { name: 'NotAllowedError' });
    const share = vi.fn().mockRejectedValue(denied);
    Object.assign(navigator, { share, canShare: () => true });
    Object.assign(URL, { createObjectURL: vi.fn().mockReturnValue('blob:y'), revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await openBackup();
    nav('Daten sichern');
    fireEvent.click(await screen.findByRole('button', { name: 'Backup-Datei teilen' }));
    await screen.findByText('Backup gespeichert');
    expect(share).toHaveBeenCalledTimes(2);
    expect(click).toHaveBeenCalledTimes(1);
    expect((await getMeta()).lastBackupAt).not.toBeNull();
  });

  it('keeps the retry button when the retry is cancelled', async () => {
    const denied = Object.assign(new Error('x'), { name: 'NotAllowedError' });
    const abort = Object.assign(new Error('x'), { name: 'AbortError' });
    const share = vi.fn().mockRejectedValueOnce(denied).mockRejectedValueOnce(abort);
    Object.assign(navigator, { share, canShare: () => true });
    await openBackup();
    nav('Daten sichern');
    fireEvent.click(await screen.findByRole('button', { name: 'Backup-Datei teilen' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'Backup-Datei teilen' })).toBeTruthy();
    expect((await getMeta()).lastBackupAt).toBeNull();
  });

  async function backupJson() {
    const w = weightWorkout('imp', 2, 70);
    return JSON.stringify({
      version: 1,
      exportedAt: iso(0),
      exercises: [{ id: 'e1', name: 'Rudern', kind: 'weight' }],
      templates: [],
      workouts: [w],
      meta: { lastBackupAt: iso(1) },
    });
  }
  function pick(content: string) {
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    const file = new File([content], 'b.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
  }

  it('asks before replacing, then replaces everything and shows "Daten geladen"', async () => {
    await saveExercise({ id: 'old', name: 'Alt', kind: 'weight' });
    await openBackup();
    pick(await backupJson());
    await screen.findByText('Alle Daten auf diesem Gerät werden durch das Backup ersetzt.');
    expect((await listExercises()).map((e) => e.name)).toEqual(['Alt']);
    fireEvent.click(screen.getByRole('button', { name: 'Ersetzen' }));
    await screen.findByText('Daten geladen');
    expect((await listExercises()).map((e) => e.name)).toEqual(['Rudern']);
    expect(await listWorkouts()).toHaveLength(1);
    // app reloaded its data: progress shows the imported exercise
    nav('Fortschritt');
    await screen.findByRole('button', { name: 'Rudern' });
  });

  it('can cancel the import and changes nothing', async () => {
    await saveExercise({ id: 'old', name: 'Alt', kind: 'weight' });
    await openBackup();
    pick(await backupJson());
    fireEvent.click(await screen.findByRole('button', { name: 'Abbrechen' }));
    expect(screen.queryByRole('button', { name: 'Ersetzen' })).toBeNull();
    expect((await listExercises()).map((e) => e.name)).toEqual(['Alt']);
  });

  it('rejects valid JSON with damaged content and keeps old data', async () => {
    await saveExercise({ id: 'old', name: 'Alt', kind: 'weight' });
    await openBackup();
    pick(JSON.stringify({ version: 1, exercises: [{ id: 1 }], templates: [], workouts: [], meta: { lastBackupAt: null } }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Dieses Backup ist unvollständig oder beschädigt. Es wurde nichts geändert.');
    expect(screen.queryByRole('button', { name: 'Ersetzen' })).toBeNull();
    expect((await listExercises()).map((e) => e.name)).toEqual(['Alt']);
  });

  it('rejects a non-backup file with a message and keeps old data', async () => {
    await saveExercise({ id: 'old', name: 'Alt', kind: 'weight' });
    await openBackup();
    pick('das ist kein json');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Diese Datei ist kein Lifemax Backup.');
    expect(screen.queryByRole('button', { name: 'Ersetzen' })).toBeNull();
    expect((await listExercises()).map((e) => e.name)).toEqual(['Alt']);
  });
});

describe('backup hint on Home', () => {
  async function home() {
    render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
  }

  it('shows no hint for a brand-new user', async () => {
    await home();
    expect(screen.queryByText(/Letztes Backup|Noch kein Backup/)).toBeNull();
  });

  it('shows "Noch kein Backup gespeichert" once a finished workout exists, and the button opens Backup', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveWorkout(weightWorkout('w1', 1, 50));
    await home();
    await screen.findByText('Noch kein Backup gespeichert');
    fireEvent.click(screen.getByRole('button', { name: 'Daten sichern' }));
    expect(await screen.findByRole('heading', { name: 'Backup' })).toBeTruthy();
  });

  it('shows the 30 day hint only when the last backup is older than 30 days', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveWorkout(weightWorkout('w1', 1, 50));
    await setMeta({ lastBackupAt: iso(31) });
    await home();
    await screen.findByText('Letztes Backup vor über 30 Tagen');
    cleanup();
    await closeDb();
    await setMeta({ lastBackupAt: iso(29) });
    await home();
    expect(screen.queryByText(/Letztes Backup|Noch kein Backup/)).toBeNull();
  });
});


describe('tonnen', () => {
  it('uses the singular for exactly 1 and the plural otherwise', async () => {
    const { tonnen } = await import('../../src/ui/Progress');
    expect(tonnen(1000)).toBe('1 Tonne gestemmt!');
    expect(tonnen(1049)).toBe('1 Tonne gestemmt!');
    expect(tonnen(1050)).toBe('1,1 Tonnen gestemmt!');
    expect(tonnen(1440)).toBe('1,4 Tonnen gestemmt!');
  });
});
