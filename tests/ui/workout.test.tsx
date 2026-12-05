import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../../src/model/db';
import { App } from '../../src/ui/App';
import { hasNewBest, increases } from '../../src/ui/Workout';
import {
  closeDb,
  getOpenWorkout,
  listExercises,
  listWorkouts,
  saveExercise,
  saveTemplate,
  saveWorkout,
} from '../../src/model/db';
import type { SetEntry, Workout } from '../../src/model/types';

beforeEach(async () => {
  await closeDb();
  globalThis.indexedDB = new IDBFactory();
});

afterEach(() => {
  cleanup();
});

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function finished(id: string, startedAt: string, exercises: Workout['exercises'], runs: Workout['runs'] = []): Workout {
  return { id, startedAt, finishedAt: startedAt, templateId: null, exercises, runs };
}

const sets = (n: number, reps: number, weightKg: number | null): SetEntry[] =>
  Array.from({ length: n }, () => ({ reps, weightKg }));

/** Bankdrücken (weight), Klimmzüge (bodyweight), Schulterdrücken (weight), Lauf 5 km (run). */
async function seedBasics() {
  await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
  await saveExercise({ id: 'e2', name: 'Klimmzüge', kind: 'bodyweight' });
  await saveExercise({ id: 'e3', name: 'Schulterdrücken', kind: 'weight' });
  await saveExercise({ id: 'r1', name: 'Lauf 5 km', kind: 'run' });
  await saveTemplate({ id: 't1', name: 'Push', exerciseIds: ['e1', 'e2', 'e3'] });
  await saveTemplate({ id: 't2', name: 'Laufen', exerciseIds: ['r1'] });
}

async function startTemplate(name: string) {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${name}`) }));
  await screen.findByRole('button', { name: 'Training beenden' });
}

const exerciseBox = (name: string) => within(screen.getByRole('article', { name }));

async function openSets(): Promise<SetEntry[][]> {
  const w = await getOpenWorkout();
  return w ? w.exercises.map((e) => e.sets) : [];
}

describe('workout logging (brief)', () => {
  it('prefills sets from the last finished workout', async () => {
    await seedBasics();
    await saveWorkout(finished('old', '2026-01-01T10:00:00.000Z', [{ exerciseId: 'e1', sets: sets(3, 10, 50) }]));
    await saveWorkout(
      finished('w0', '2026-01-08T10:00:00.000Z', [
        { exerciseId: 'e1', sets: sets(3, 8, 60) },
        { exerciseId: 'e2', sets: sets(3, 10, null) },
      ]),
    );
    await startTemplate('Push');

    const bank = exerciseBox('Bankdrücken');
    expect(bank.getByText('Letztes Mal: 3 × 8 × 60 kg')).toBeTruthy();
    for (const n of [1, 2, 3]) {
      expect((bank.getByLabelText(`Gewicht in kg, Satz ${n}`) as HTMLInputElement).value).toBe('60');
      expect((bank.getByLabelText(`Wiederholungen, Satz ${n}`) as HTMLInputElement).value).toBe('8');
    }
    const pull = exerciseBox('Klimmzüge');
    expect(pull.getByText('Letztes Mal: 3 × 10 Wdh')).toBeTruthy();
    expect(pull.queryByLabelText('Gewicht in kg, Satz 1')).toBeNull();
    expect(pull.queryByRole('button', { name: /Gewicht plus/ })).toBeNull();

    // first time ever: no "Letztes Mal" line, defaults
    const shoulder = exerciseBox('Schulterdrücken');
    expect(shoulder.queryByText(/Letztes Mal/)).toBeNull();
    expect((shoulder.getByLabelText('Gewicht in kg, Satz 1') as HTMLInputElement).value).toBe('20');

    // stored open workout has no "done" flags yet
    const stored = await openSets();
    expect(stored[0]).toEqual(sets(3, 8, 60));
  });

  it('plus button adds 2.5 kg', async () => {
    await seedBasics();
    await saveWorkout(finished('w0', '2026-01-08T10:00:00.000Z', [{ exerciseId: 'e1', sets: sets(3, 8, 60) }]));
    await startTemplate('Push');
    const bank = exerciseBox('Bankdrücken');
    fireEvent.click(bank.getByRole('button', { name: 'Gewicht plus 2,5 kg, Satz 1' }));
    expect((bank.getByLabelText('Gewicht in kg, Satz 1') as HTMLInputElement).value).toBe('62,5');
    await waitFor(async () => expect((await openSets())[0][0].weightKg).toBe(62.5));

    fireEvent.click(bank.getByRole('button', { name: 'Gewicht minus 2,5 kg, Satz 2' }));
    fireEvent.click(bank.getByRole('button', { name: 'Wiederholungen plus 1, Satz 3' }));
    await waitFor(async () => {
      const s = (await openSets())[0];
      expect(s[1].weightKg).toBe(57.5);
      expect(s[2].reps).toBe(9);
    });
  });

  it('typed "62,5" is stored as 62.5', async () => {
    await seedBasics();
    await startTemplate('Push');
    const input = exerciseBox('Bankdrücken').getByLabelText('Gewicht in kg, Satz 2') as HTMLInputElement;
    expect(input.getAttribute('inputmode')).toBe('decimal');
    fireEvent.input(input, { target: { value: '62,5' } });
    await waitFor(async () => expect((await openSets())[0][1].weightKg).toBe(62.5));
    fireEvent.blur(input);
    expect(input.value).toBe('62,5');

    // dot is accepted as well
    const reps = exerciseBox('Bankdrücken').getByLabelText('Wiederholungen, Satz 2') as HTMLInputElement;
    fireEvent.input(reps, { target: { value: '12' } });
    await waitFor(async () => expect((await openSets())[0][1].reps).toBe(12));
    const w3 = exerciseBox('Bankdrücken').getByLabelText('Gewicht in kg, Satz 3') as HTMLInputElement;
    fireEvent.input(w3, { target: { value: '70.5' } });
    await waitFor(async () => expect((await openSets())[0][2].weightKg).toBe(70.5));
  });

  it('every change is saved; reloading shows "Training fortsetzen" with the same sets', async () => {
    await seedBasics();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Push/ }));
    await screen.findByRole('button', { name: 'Training beenden' });

    const bank = exerciseBox('Bankdrücken');
    fireEvent.click(bank.getByRole('button', { name: 'Gewicht plus 2,5 kg, Satz 1' }));
    fireEvent.click(bank.getByRole('button', { name: 'Gewicht plus 2,5 kg, Satz 1' }));
    fireEvent.click(bank.getByRole('button', { name: 'Wiederholungen minus 1, Satz 2' }));
    fireEvent.click(bank.getByRole('button', { name: 'Satz 1 erledigt' }));
    await waitFor(async () => {
      const s = (await openSets())[0];
      expect(s[0]).toEqual({ reps: 10, weightKg: 25, done: true });
      expect(s[1].reps).toBe(9);
    });

    cleanup();
    await closeDb();

    render(<App />);
    const cont = await screen.findByRole('button', { name: 'Training fortsetzen' });
    // start options are replaced while a workout is open
    expect(screen.queryByRole('button', { name: 'Frei starten' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Push/ })).toBeNull();
    fireEvent.click(cont);
    await screen.findByRole('button', { name: 'Training beenden' });
    const again = exerciseBox('Bankdrücken');
    expect((again.getByLabelText('Gewicht in kg, Satz 1') as HTMLInputElement).value).toBe('25');
    expect((again.getByLabelText('Wiederholungen, Satz 2') as HTMLInputElement).value).toBe('9');
    expect(again.getByRole('button', { name: 'Satz 1 erledigt' }).getAttribute('aria-pressed')).toBe('true');
    expect(again.getByRole('button', { name: 'Satz 2 erledigt' }).getAttribute('aria-pressed')).toBe('false');
    expect(within(screen.getByRole('navigation')).getByRole('button', { name: 'Training' }).getAttribute('aria-current')).toBe('page');
  });

  it('run entry shows pace "5:00 /km" for 5 km in 25:00', async () => {
    await seedBasics();
    await startTemplate('Laufen');
    // placeholder stored immediately so it survives a restart
    expect((await getOpenWorkout())!.runs).toEqual([{ exerciseId: 'r1', distanceKm: 0, durationSec: 0 }]);

    const run = exerciseBox('Lauf 5 km');
    const dist = run.getByLabelText('Distanz in km') as HTMLInputElement;
    const time = run.getByLabelText('Zeit (mm:ss)') as HTMLInputElement;
    expect(dist.value).toBe('');
    expect(time.value).toBe('');
    expect(run.getByText('Tempo: –')).toBeTruthy();

    fireEvent.input(dist, { target: { value: '5' } });
    expect(run.getByText('Tempo: –')).toBeTruthy();
    fireEvent.input(time, { target: { value: '25:00' } });
    expect(run.getByText('Tempo: 5:00 /km')).toBeTruthy();
    await waitFor(async () =>
      expect((await getOpenWorkout())!.runs).toEqual([{ exerciseId: 'r1', distanceKm: 5, durationSec: 1500 }]),
    );
  });

  it('finish screen lists exercises with higher top weight than last time', async () => {
    await seedBasics();
    await saveWorkout(
      finished('w0', '2026-01-08T10:00:00.000Z', [
        { exerciseId: 'e1', sets: sets(2, 8, 60) },
        { exerciseId: 'e2', sets: sets(2, 8, null) },
        { exerciseId: 'e3', sets: sets(2, 8, 40) },
      ]),
    );
    await startTemplate('Push');
    const bank = exerciseBox('Bankdrücken');
    fireEvent.click(bank.getByRole('button', { name: 'Gewicht plus 2,5 kg, Satz 1' }));
    fireEvent.click(bank.getByRole('button', { name: 'Satz 1 erledigt' }));
    fireEvent.click(bank.getByRole('button', { name: 'Satz 2 erledigt' }));
    const pull = exerciseBox('Klimmzüge');
    fireEvent.click(pull.getByRole('button', { name: 'Wiederholungen plus 1, Satz 1' }));
    fireEvent.click(pull.getByRole('button', { name: 'Wiederholungen plus 1, Satz 1' }));
    fireEvent.click(pull.getByRole('button', { name: 'Satz 1 erledigt' }));
    const shoulder = exerciseBox('Schulterdrücken');
    fireEvent.click(shoulder.getByRole('button', { name: 'Satz 1 erledigt' }));

    click('Training beenden');
    click('Nur abgehakte speichern');
    await screen.findByText('Bankdrücken: 60 → 62,5 kg');
    expect(screen.getByText('Klimmzüge: 8 → 10 Wdh')).toBeTruthy();
    expect(screen.queryByText(/Schulterdrücken/)).toBeNull();

    const [w] = await listWorkouts();
    expect(w.finishedAt).not.toBeNull();

    click('Zurück zum Start');
    await screen.findByRole('button', { name: /^Push/ });
    expect(screen.queryByRole('button', { name: 'Training fortsetzen' })).toBeNull();
  });
});

describe('workout logging (rulings R13/R14 and details)', () => {
  it('"erledigt" toggles and on finish only done sets are kept, empty exercises and runs dropped', async () => {
    await seedBasics();
    await saveTemplate({ id: 't3', name: 'Mix', exerciseIds: ['e1', 'e2', 'r1'] });
    await startTemplate('Mix');
    const bank = exerciseBox('Bankdrücken');
    const done2 = bank.getByRole('button', { name: 'Satz 2 erledigt' });
    expect(done2.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(done2);
    expect(done2.getAttribute('aria-pressed')).toBe('true');
    expect(done2.textContent).toContain('✓');
    fireEvent.click(bank.getByRole('button', { name: 'Satz 3 erledigt' }));
    fireEvent.click(bank.getByRole('button', { name: 'Satz 3 erledigt' })); // undo
    await waitFor(async () => {
      const s = (await openSets())[0];
      expect(s.map((x) => x.done === true)).toEqual([false, true, false]);
    });

    click('Training beenden');
    click('Nur abgehakte speichern');
    await screen.findByText('Training gespeichert');
    const [w] = await listWorkouts();
    expect(w.finishedAt).not.toBeNull();
    expect(w.exercises).toEqual([{ exerciseId: 'e1', sets: [{ reps: 10, weightKg: 20, done: true }] }]);
    expect(w.runs).toEqual([]);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('shows "Letztes Mal" per set when sets differ', async () => {
    await seedBasics();
    await saveWorkout(
      finished('w0', '2026-01-08T10:00:00.000Z', [
        { exerciseId: 'e1', sets: [{ reps: 10, weightKg: 60 }, { reps: 8, weightKg: 62.5 }] },
        { exerciseId: 'e2', sets: [{ reps: 10, weightKg: null }, { reps: 8, weightKg: null }] },
      ]),
    );
    await startTemplate('Push');
    expect(exerciseBox('Bankdrücken').getByText('Letztes Mal: 10 × 60 kg, 8 × 62,5 kg')).toBeTruthy();
    expect(exerciseBox('Klimmzüge').getByText('Letztes Mal: 10 Wdh, 8 Wdh')).toBeTruthy();
  });

  it('ignores the open workout for prefill and "Letztes Mal" (only finished count)', async () => {
    await seedBasics();
    await saveWorkout({
      id: 'open',
      startedAt: '2026-01-08T10:00:00.000Z',
      finishedAt: null,
      templateId: 't1',
      exercises: [{ exerciseId: 'e1', sets: sets(1, 5, 99) }],
      runs: [],
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Training fortsetzen' }));
    const bank = within(await screen.findByRole('article', { name: 'Bankdrücken' }));
    expect(bank.queryByText(/Letztes Mal/)).toBeNull();
    expect((bank.getByLabelText('Gewicht in kg, Satz 1') as HTMLInputElement).value).toBe('99');
  });

  it('"+ Satz" copies the last set; minus never goes below 0', async () => {
    await seedBasics();
    await startTemplate('Push');
    const bank = exerciseBox('Bankdrücken');
    fireEvent.input(bank.getByLabelText('Gewicht in kg, Satz 3'), { target: { value: '42,5' } });
    fireEvent.click(bank.getByRole('button', { name: 'Satz 3 erledigt' }));
    fireEvent.click(bank.getByRole('button', { name: '+ Satz' }));
    expect((bank.getByLabelText('Gewicht in kg, Satz 4') as HTMLInputElement).value).toBe('42,5');
    expect(bank.getByRole('button', { name: 'Satz 4 erledigt' }).getAttribute('aria-pressed')).toBe('false');
    await waitFor(async () => expect((await openSets())[0][3]).toEqual({ reps: 10, weightKg: 42.5 }));

    const pull = exerciseBox('Klimmzüge');
    fireEvent.input(pull.getByLabelText('Wiederholungen, Satz 1'), { target: { value: '0' } });
    fireEvent.click(pull.getByRole('button', { name: 'Wiederholungen minus 1, Satz 1' }));
    expect((pull.getByLabelText('Wiederholungen, Satz 1') as HTMLInputElement).value).toBe('0');
    fireEvent.input(bank.getByLabelText('Gewicht in kg, Satz 1'), { target: { value: '1' } });
    fireEvent.click(bank.getByRole('button', { name: 'Gewicht minus 2,5 kg, Satz 1' }));
    expect((bank.getByLabelText('Gewicht in kg, Satz 1') as HTMLInputElement).value).toBe('0');
  });

  it('invalid input is not saved and shows a neutral hint', async () => {
    await seedBasics();
    await startTemplate('Push');
    const bank = exerciseBox('Bankdrücken');
    fireEvent.input(bank.getByLabelText('Gewicht in kg, Satz 1'), { target: { value: 'abc' } });
    expect(bank.getByText('Bitte eine Zahl eingeben, z.B. 62,5')).toBeTruthy();
    fireEvent.input(bank.getByLabelText('Wiederholungen, Satz 1'), { target: { value: '8,5' } });
    expect(bank.getByText('Bitte eine ganze Zahl eingeben')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 20));
    expect((await openSets())[0][0]).toEqual({ reps: 10, weightKg: 20 });

    cleanup();
    await closeDb();
    globalThis.indexedDB = new IDBFactory();
    await seedBasics();
    await startTemplate('Laufen');
    const run = exerciseBox('Lauf 5 km');
    fireEvent.input(run.getByLabelText('Zeit (mm:ss)'), { target: { value: '25:99' } });
    expect(run.getByText('Bitte Zeit eingeben, z.B. 25:00')).toBeTruthy();
    fireEvent.input(run.getByLabelText('Distanz in km'), { target: { value: 'x' } });
    expect(run.getByText('Bitte eine Zahl eingeben, z.B. 5,2')).toBeTruthy();
    expect(run.getByText('Tempo: –')).toBeTruthy();
    await new Promise((r) => setTimeout(r, 20));
    expect((await getOpenWorkout())!.runs[0]).toEqual({ exerciseId: 'r1', distanceKm: 0, durationSec: 0 });
  });

  it('run accepts "25" and "1:02:15" and survives a restart', async () => {
    await seedBasics();
    await startTemplate('Laufen');
    const run = exerciseBox('Lauf 5 km');
    fireEvent.input(run.getByLabelText('Distanz in km'), { target: { value: '10' } });
    fireEvent.input(run.getByLabelText('Zeit (mm:ss)'), { target: { value: '1:02:15' } });
    expect(run.getByText('Tempo: 6:14 /km')).toBeTruthy();
    fireEvent.input(run.getByLabelText('Zeit (mm:ss)'), { target: { value: '50' } });
    expect(run.getByText('Tempo: 5:00 /km')).toBeTruthy();
    await waitFor(async () => expect((await getOpenWorkout())!.runs[0].durationSec).toBe(3000));

    cleanup();
    await closeDb();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Training fortsetzen' }));
    const again = within(await screen.findByRole('article', { name: 'Lauf 5 km' }));
    expect((again.getByLabelText('Distanz in km') as HTMLInputElement).value).toBe('10');
    expect((again.getByLabelText('Zeit (mm:ss)') as HTMLInputElement).value).toBe('50:00');
    expect(again.getByText('Tempo: 5:00 /km')).toBeTruthy();
  });

  it('"Frei starten" from Home, then "+ Übung" adds an existing and a new exercise', async () => {
    await seedBasics();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Frei starten' }));
    await screen.findByRole('button', { name: 'Training beenden' });
    expect(within(screen.getByRole('navigation')).getByRole('button', { name: 'Training' }).getAttribute('aria-current')).toBe('page');
    const w = (await getOpenWorkout())!;
    expect(w.templateId).toBeNull();
    expect(w.exercises).toEqual([]);

    click('+ Übung');
    click('Bankdrücken hinzufügen');
    await screen.findByRole('article', { name: 'Bankdrücken' });

    click('+ Übung');
    expect(screen.queryByRole('button', { name: 'Bankdrücken hinzufügen' })).toBeNull();
    click('Lauf 5 km hinzufügen');
    await screen.findByRole('article', { name: 'Lauf 5 km' });

    click('+ Übung');
    fireEvent.input(screen.getByLabelText('Name der neuen Übung'), { target: { value: 'Dips' } });
    click('Körpergewicht');
    click('Übung anlegen');
    const dips = within(await screen.findByRole('article', { name: 'Dips' }));
    expect(dips.queryByLabelText('Gewicht in kg, Satz 1')).toBeNull();

    await waitFor(async () => {
      const open = (await getOpenWorkout())!;
      const exs = await listExercises();
      const dipsId = exs.find((e) => e.name === 'Dips')!.id;
      expect(exs.find((e) => e.name === 'Dips')!.kind).toBe('bodyweight');
      expect(open.exercises.map((e) => e.exerciseId)).toEqual(['e1', dipsId]);
      expect(open.runs).toEqual([{ exerciseId: 'r1', distanceKm: 0, durationSec: 0 }]);
    });
  });

  it('Training tab without an open workout offers "Frei starten"', async () => {
    await seedBasics();
    render(<App />);
    await screen.findByRole('button', { name: /^Push/ });
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: 'Training' }));
    await screen.findByText('Kein offenes Training.');
    click('Frei starten');
    await screen.findByRole('button', { name: 'Training beenden' });
    expect(await getOpenWorkout()).not.toBeNull();
  });

  it('shows "Training gespeichert" when nothing rose, then back to Start', async () => {
    await seedBasics();
    await saveWorkout(finished('w0', '2026-01-08T10:00:00.000Z', [{ exerciseId: 'e1', sets: sets(3, 8, 60) }]));
    await startTemplate('Push');
    fireEvent.click(exerciseBox('Bankdrücken').getByRole('button', { name: 'Satz 1 erledigt' }));
    click('Training beenden');
    click('Nur abgehakte speichern');
    await screen.findByText('Training gespeichert');
    expect(screen.queryByText(/→/)).toBeNull();
    click('Zurück zum Start');
    await screen.findByRole('button', { name: 'Frei starten' });
  });

  it('shows a neutral message when saving fails', async () => {
    await seedBasics();
    await startTemplate('Push');
    const spy = vi.spyOn(db, 'saveWorkout').mockRejectedValue(new Error('blocked'));
    fireEvent.click(exerciseBox('Bankdrücken').getByRole('button', { name: 'Gewicht plus 2,5 kg, Satz 1' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Speichern hat nicht geklappt. Bitte nochmals versuchen.');
    spy.mockRestore();
  });

  it('every control button has an accessible name', async () => {
    await seedBasics();
    await saveTemplate({ id: 't3', name: 'Mix', exerciseIds: ['e1', 'e2', 'r1'] });
    await startTemplate('Mix');
    for (const b of screen.getAllByRole('button')) {
      const name = b.getAttribute('aria-label') ?? b.textContent ?? '';
      expect(name.trim().length).toBeGreaterThan(1);
    }
    expect(document.body.textContent).not.toContain('ß');
  });
});

describe('fix round 1 (R13b and review)', () => {
  it('unticked sets: neutral step; "Weiter trainieren" keeps the workout open', async () => {
    await seedBasics();
    await startTemplate('Push');
    fireEvent.click(exerciseBox('Bankdrücken').getByRole('button', { name: 'Satz 1 erledigt' }));
    click('Training beenden');
    // 3 exercises × 3 sets, one ticked
    expect(screen.getByText('8 Sätze sind nicht abgehakt.')).toBeTruthy();
    const step = within(screen.getByRole('group', { name: 'Training beenden' }));
    const names = step.getAllByRole('button').map((b) => b.textContent);
    expect(names).toEqual(['Alle als erledigt speichern', 'Nur abgehakte speichern', 'Weiter trainieren']);
    expect(document.body.textContent).not.toContain('ß');

    click('Weiter trainieren');
    expect(screen.queryByText(/nicht abgehakt/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Training beenden' })).toBeTruthy();
    expect((await getOpenWorkout())!.finishedAt).toBeNull();
  });

  it('"Alle als erledigt speichern" keeps every set', async () => {
    await seedBasics();
    await startTemplate('Push');
    click('Training beenden');
    click('Alle als erledigt speichern');
    await screen.findByText('Training gespeichert');
    const [w] = await listWorkouts();
    expect(w.finishedAt).not.toBeNull();
    expect(w.exercises.map((e) => e.sets.length)).toEqual([3, 3, 3]);
    expect(w.exercises.every((e) => e.sets.every((s) => s.done === true))).toBe(true);
  });

  it('singular text for one unticked set; all ticked finishes directly', async () => {
    await seedBasics();
    await saveTemplate({ id: 't4', name: 'Solo', exerciseIds: ['e1'] });
    await startTemplate('Solo');
    const bank = exerciseBox('Bankdrücken');
    fireEvent.click(bank.getByRole('button', { name: 'Satz 1 erledigt' }));
    fireEvent.click(bank.getByRole('button', { name: 'Satz 2 erledigt' }));
    click('Training beenden');
    expect(screen.getByText('1 Satz ist nicht abgehakt.')).toBeTruthy();
    click('Weiter trainieren');
    fireEvent.click(exerciseBox('Bankdrücken').getByRole('button', { name: 'Satz 3 erledigt' }));
    click('Training beenden');
    expect(screen.queryByText(/nicht abgehakt/)).toBeNull();
    await screen.findByText('Training gespeichert');
    expect((await listWorkouts())[0].exercises[0].sets).toHaveLength(3);
  });

  it('ticking the last open set while the step is shown returns to the plain finish button', async () => {
    await seedBasics();
    await saveTemplate({ id: 't4', name: 'Solo', exerciseIds: ['e1'] });
    await startTemplate('Solo');
    const bank = exerciseBox('Bankdrücken');
    fireEvent.click(bank.getByRole('button', { name: 'Satz 1 erledigt' }));
    fireEvent.click(bank.getByRole('button', { name: 'Satz 2 erledigt' }));
    click('Training beenden');
    expect(screen.getByText('1 Satz ist nicht abgehakt.')).toBeTruthy();
    fireEvent.click(bank.getByRole('button', { name: 'Satz 3 erledigt' }));
    expect(screen.queryByText(/nicht abgehakt/)).toBeNull();
    expect(screen.queryByRole('group', { name: 'Training beenden' })).toBeNull();
    // unticking again does not bring the step back by itself
    fireEvent.click(bank.getByRole('button', { name: 'Satz 3 erledigt' }));
    expect(screen.queryByText(/nicht abgehakt/)).toBeNull();
    fireEvent.click(bank.getByRole('button', { name: 'Satz 3 erledigt' }));
    click('Training beenden');
    await screen.findByText('Training gespeichert');
  });

  it('"Nur abgehakte speichern" with nothing ticked says nothing was saved', async () => {
    await seedBasics();
    await startTemplate('Push');
    click('Training beenden');
    expect(screen.getByText('9 Sätze sind nicht abgehakt.')).toBeTruthy();
    click('Nur abgehakte speichern');
    await screen.findByText('Training beendet, keine Sätze gespeichert');
    expect(screen.queryByText('Training gespeichert')).toBeNull();
    const [w] = await listWorkouts();
    expect(w.finishedAt).not.toBeNull();
    expect(w.exercises).toEqual([]);
  });

  it('a run-only workout without distance finishes with the "nothing saved" text', async () => {
    await seedBasics();
    await startTemplate('Laufen');
    click('Training beenden'); // no sets: no step
    await screen.findByText('Training beendet, keine Sätze gespeichert');
  });

  it('a tap during the finish save neither reopens the workout nor fails', async () => {
    await seedBasics();
    await saveTemplate({ id: 't4', name: 'Solo', exerciseIds: ['e1'] });
    await startTemplate('Solo');
    for (const n of [1, 2, 3]) {
      fireEvent.click(exerciseBox('Bankdrücken').getByRole('button', { name: `Satz ${n} erledigt` }));
    }
    await waitFor(async () => expect((await openSets())[0].every((s) => s.done)).toBe(true));

    const real = db.saveWorkout;
    let release = () => {};
    const saved: Workout[] = [];
    const spy = vi.spyOn(db, 'saveWorkout').mockImplementation(async (w) => {
      saved.push(w);
      if (w.finishedAt !== null) await new Promise<void>((r) => (release = r));
      return real(w);
    });
    click('Training beenden');
    fireEvent.click(exerciseBox('Bankdrücken').getByRole('button', { name: 'Gewicht plus 2,5 kg, Satz 1' }));
    click('Training beenden');
    release();
    await screen.findByText('Training gespeichert');
    spy.mockRestore();

    expect(saved).toHaveLength(1);
    expect(saved[0].finishedAt).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await getOpenWorkout()).toBeNull();
    expect((await listWorkouts())[0].exercises[0].sets[0].weightKg).toBe(20);
  });

  it('starting while a workout is already open continues it instead of creating a second', async () => {
    await seedBasics();
    render(<App />);
    const push = await screen.findByRole('button', { name: /^Push/ });
    // another tab/session opened a workout after Home was shown
    await saveWorkout({
      id: 'open',
      startedAt: '2026-01-08T10:00:00.000Z',
      finishedAt: null,
      templateId: null,
      exercises: [{ exerciseId: 'e3', sets: sets(1, 5, 30) }],
      runs: [],
    });
    fireEvent.click(push);
    await screen.findByRole('article', { name: 'Schulterdrücken' });
    expect(screen.queryByRole('article', { name: 'Bankdrücken' })).toBeNull();
    const all = await listWorkouts();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe('open');
  });

  it('"Frei starten" on the Training tab updates Start to "Training fortsetzen"', async () => {
    await seedBasics();
    render(<App />);
    await screen.findByRole('button', { name: /^Push/ });
    const nav = within(screen.getByRole('navigation'));
    fireEvent.click(nav.getByRole('button', { name: 'Training' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Frei starten' }));
    await screen.findByRole('button', { name: 'Training beenden' });
    fireEvent.click(nav.getByRole('button', { name: 'Start' }));
    await screen.findByRole('button', { name: 'Training fortsetzen' });
    expect(await listWorkouts()).toHaveLength(1);
  });

  it('time "25:" while typing shows no hint and is not saved', async () => {
    await seedBasics();
    await startTemplate('Laufen');
    const run = exerciseBox('Lauf 5 km');
    const time = run.getByLabelText('Zeit (mm:ss)') as HTMLInputElement;
    fireEvent.input(time, { target: { value: '25:' } });
    expect(run.queryByText('Bitte Zeit eingeben, z.B. 25:00')).toBeNull();
    expect(time.getAttribute('aria-invalid')).toBe('false');
    expect(time.value).toBe('25:');
    fireEvent.input(time, { target: { value: '25:3' } });
    await waitFor(async () => expect((await getOpenWorkout())!.runs[0].durationSec).toBe(1503));
  });

  it('set field hints are linked with aria-describedby', async () => {
    await seedBasics();
    await startTemplate('Push');
    const bank = exerciseBox('Bankdrücken');
    const input = bank.getByLabelText('Gewicht in kg, Satz 2');
    fireEvent.input(input, { target: { value: 'abc' } });
    const hintId = input.getAttribute('aria-describedby');
    expect(hintId).toBeTruthy();
    expect(document.getElementById(hintId!)!.textContent).toBe('Bitte eine Zahl eingeben, z.B. 62,5');
    const reps = bank.getByLabelText('Wiederholungen, Satz 2');
    fireEvent.input(reps, { target: { value: 'x' } });
    expect(document.getElementById(reps.getAttribute('aria-describedby')!)!.textContent).toBe(
      'Bitte eine ganze Zahl eingeben',
    );
  });
});

describe('start values and comparison (task 2)', () => {
  it('prefills a workout from start values when there is no history', async () => {
    await saveExercise({
      id: 's1',
      name: 'Kniebeuge',
      kind: 'weight',
      start: { sets: 4, reps: 8, weightKg: 40 },
    });
    await saveTemplate({ id: 'ts', name: 'Beine', exerciseIds: ['s1'] });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Beine/ }));
    const art = within(await screen.findByRole('article', { name: 'Kniebeuge' }));
    expect(art.getAllByLabelText(/^Wiederholungen, Satz/)).toHaveLength(4);
    expect((art.getByLabelText('Wiederholungen, Satz 4') as HTMLInputElement).value).toBe('8');
    expect((art.getByLabelText('Gewicht in kg, Satz 4') as HTMLInputElement).value).toBe('40');
  });

  const bench = [{ id: 'e1', name: 'Bankdrücken', kind: 'weight' as const }];
  const log = (reps: number, kg: number) => ({
    exerciseId: 'e1',
    sets: sets(3, reps, kg),
  });

  it('increases reports more reps at the same top weight; hasNewBest agrees', () => {
    const before = finished('h1', '2026-01-01T10:00:00.000Z', [log(6, 60)]);
    const now = finished('h2', '2026-01-08T10:00:00.000Z', [log(8, 60)]);
    expect(increases(now, [before], bench)).toEqual(['Bankdrücken: 60 kg, 6 → 8 Wdh']);
    expect(hasNewBest(now, [before])).toBe(true);
  });

  it('equal result gives no line and no new best', () => {
    const before = finished('h1', '2026-01-01T10:00:00.000Z', [log(8, 60)]);
    const now = finished('h2', '2026-01-08T10:00:00.000Z', [log(8, 60)]);
    expect(increases(now, [before], bench)).toEqual([]);
    expect(hasNewBest(now, [before])).toBe(false);
  });

  it('first-ever workout is not a new best', () => {
    const now = finished('h2', '2026-01-08T10:00:00.000Z', [log(8, 60)]);
    expect(hasNewBest(now, [])).toBe(false);
  });
});
