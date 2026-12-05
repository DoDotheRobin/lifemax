import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../../src/model/db';
import { App } from '../../src/ui/App';
import {
  closeDb,
  listExercises,
  listTemplates,
  listWorkouts,
  saveExercise,
  saveTemplate,
  saveWorkout,
} from '../../src/model/db';

beforeEach(async () => {
  await closeDb();
  globalThis.indexedDB = new IDBFactory();
});

afterEach(() => {
  cleanup();
});

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function typeInto(label: string, value: string) {
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
}

describe('templates and exercises', () => {
  it('creates a template with two exercises and shows it on Home', async () => {
    render(<App />);
    await screen.findByText('Oberkörper');

    click('Vorlagen bearbeiten');
    typeInto('Name der neuen Vorlage', 'Zuhause');
    click('Vorlage anlegen');

    // new exercise "Liegestütze" (Körpergewicht)
    await screen.findByLabelText('Name der Vorlage');
    typeInto('Name der neuen Übung', 'Liegestütze');
    click('Körpergewicht');
    click('Übung anlegen');
    await screen.findByText(/Liegestütze/);

    // existing exercise "Bankdrücken"
    click('Bankdrücken hinzufügen');
    await screen.findByRole('button', { name: 'Bankdrücken entfernen' });

    click('Zurück zur Liste');
    click('Zurück zum Start');

    const card = (await screen.findByText('Zuhause')).closest('li, article, button, div')!;
    expect(card.textContent).toContain('Liegestütze');
    expect(card.textContent).toContain('Bankdrücken');

    const stored = (await listTemplates()).find((t) => t.name === 'Zuhause')!;
    expect(stored.exerciseIds).toHaveLength(2);
    const ex = (await listExercises()).find((e) => e.name === 'Liegestütze')!;
    expect(ex.kind).toBe('bodyweight');
  });

  it('renames a template and removes an exercise from it', async () => {
    render(<App />);
    await screen.findByText('Unterkörper');
    click('Vorlagen bearbeiten');
    click('Unterkörper');
    typeInto('Name der Vorlage', 'Beine');
    click('Name speichern');
    await screen.findByRole('heading', { name: 'Beine' });
    await screen.findByRole('button', { name: 'Kniebeuge entfernen' });
    click('Kniebeuge entfernen');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Kniebeuge entfernen' })).toBeNull());

    const t = (await listTemplates()).find((x) => x.name === 'Beine')!;
    expect(t.exerciseIds).toHaveLength(2);
    // exercise itself still exists
    expect((await listExercises()).some((e) => e.name === 'Kniebeuge')).toBe(true);
  });

  it('deleting a template keeps past workouts that used it', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveTemplate({ id: 't1', name: 'Push', exerciseIds: ['e1'] });
    await saveWorkout({
      id: 'w1',
      startedAt: '2026-01-01T10:00:00.000Z',
      finishedAt: '2026-01-01T11:00:00.000Z',
      templateId: 't1',
      exercises: [{ exerciseId: 'e1', sets: [{ reps: 8, weightKg: 60 }] }],
      runs: [],
    });

    render(<App />);
    await screen.findByText('Push');
    click('Vorlagen bearbeiten');
    click('Push');
    click('Vorlage löschen');
    // confirmation first: nothing deleted yet
    expect(await listTemplates()).toHaveLength(1);
    click('Ja, löschen');

    await waitFor(async () => expect(await listTemplates()).toHaveLength(0));
    const workouts = await listWorkouts();
    expect(workouts).toHaveLength(1);
    expect(workouts[0].exercises[0].sets[0].weightKg).toBe(60);
    expect(await listExercises()).toHaveLength(1);
  });

  it('can cancel deleting a template', async () => {
    render(<App />);
    await screen.findByText('Lauf');
    click('Vorlagen bearbeiten');
    click('Lauf');
    click('Vorlage löschen');
    click('Abbrechen');
    expect(screen.queryByRole('button', { name: 'Ja, löschen' })).toBeNull();
    expect(await listTemplates()).toHaveLength(3);
  });

  it('seeds three example templates only on first start', async () => {
    const first = render(<App />);
    await screen.findByText('Oberkörper');
    expect(screen.getByText('Unterkörper')).toBeTruthy();
    expect(screen.getByText('Lauf')).toBeTruthy();
    const names = (await listExercises()).map((e) => e.name).sort();
    expect(names).toEqual(
      ['Ausfallschritte', 'Bankdrücken', 'Kniebeuge', 'Klimmzüge', 'Kreuzheben', 'Lauf 5 km', 'Schulterdrücken'].sort(),
    );

    click('Vorlagen bearbeiten');
    click('Lauf');
    click('Vorlage löschen');
    click('Ja, löschen');
    await waitFor(async () => expect(await listTemplates()).toHaveLength(2));
    first.unmount();

    render(<App />);
    await screen.findByText('Oberkörper');
    expect(screen.queryByText('Lauf')).toBeNull();
    expect(await listTemplates()).toHaveLength(2);
  });

  it('shows a neutral message when saving fails', async () => {
    render(<App />);
    await screen.findByText('Oberkörper');
    click('Vorlagen bearbeiten');
    const spy = vi.spyOn(db, 'saveTemplate').mockRejectedValue(new Error('blocked'));
    typeInto('Name der neuen Vorlage', 'Neu');
    click('Vorlage anlegen');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Speichern hat nicht geklappt. Bitte nochmals versuchen.');
    spy.mockRestore();
    expect(await listTemplates()).toHaveLength(3);
  });

  it('shows a neutral message when loading fails', async () => {
    const spy = vi.spyOn(db, 'listTemplates').mockRejectedValue(new Error('blocked'));
    render(<App />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Daten konnten nicht geladen werden.');
    spy.mockRestore();
  });

  it('has bottom navigation with four text buttons and marks the active one', async () => {
    render(<App />);
    await screen.findByText('Oberkörper');
    const nav = within(screen.getByRole('navigation'));
    for (const name of ['Start', 'Training', 'Fortschritt', 'Backup']) {
      expect(nav.getByRole('button', { name })).toBeTruthy();
    }
    expect(nav.getByRole('button', { name: 'Start' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(nav.getByRole('button', { name: 'Training' }));
    expect(nav.getByRole('button', { name: 'Training' }).getAttribute('aria-current')).toBe('page');
    expect(nav.getByRole('button', { name: 'Start' }).getAttribute('aria-current')).toBeNull();
  });

  it('long nav labels break only at the soft hyphen, names stay whole', async () => {
    render(<App />);
    await screen.findByText('Oberkörper');
    const nav = within(screen.getByRole('navigation'));
    expect(nav.getByRole('button', { name: 'Fortschritt' }).textContent).toBe('Fort­schritt');
    expect(nav.getByRole('button', { name: 'Training' }).textContent).toBe('Trai­ning');
    expect(nav.getByRole('button', { name: 'Start' }).textContent).toBe('Start');
  });
});

describe('start values in the new exercise form', () => {
  async function openForm() {
    render(<App />);
    await screen.findByText('Oberkörper');
    click('Vorlagen bearbeiten');
    typeInto('Name der neuen Vorlage', 'Zuhause');
    click('Vorlage anlegen');
    await screen.findByLabelText('Name der Vorlage');
  }
  const val = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

  it('weight shows Sätze, Wdh, kg with defaults and saves them', async () => {
    await openForm();
    expect(val('Sätze')).toBe('3');
    expect(val('Wiederholungen')).toBe('10');
    expect(val('Gewicht in kg')).toBe('20');
    click('Sätze plus 1');
    click('Wiederholungen minus 1');
    click('Gewicht plus 2,5 kg');
    typeInto('Name der neuen Übung', 'Rudern');
    click('Übung anlegen');
    await waitFor(async () => {
      const ex = (await listExercises()).find((e) => e.name === 'Rudern')!;
      expect(ex.start).toEqual({ sets: 4, reps: 9, weightKg: 22.5 });
    });
  });

  it('bodyweight has no kg and saves weightKg null', async () => {
    await openForm();
    click('Körpergewicht');
    expect(screen.getByLabelText('Sätze')).toBeTruthy();
    expect(screen.getByLabelText('Wiederholungen')).toBeTruthy();
    expect(screen.queryByLabelText('Gewicht in kg')).toBeNull();
    typeInto('Name der neuen Übung', 'Dips');
    click('Übung anlegen');
    await waitFor(async () => {
      const ex = (await listExercises()).find((e) => e.name === 'Dips')!;
      expect(ex.start).toEqual({ sets: 3, reps: 10, weightKg: null });
    });
  });

  it('run has no start values', async () => {
    await openForm();
    click('Lauf');
    expect(screen.queryByLabelText('Sätze')).toBeNull();
    typeInto('Name der neuen Übung', 'Joggen');
    click('Übung anlegen');
    await waitFor(async () => {
      const ex = (await listExercises()).find((e) => e.name === 'Joggen')!;
      expect(ex.start).toBeUndefined();
    });
  });

  it('lower bounds: Sätze 1, Wdh 0, kg 0', async () => {
    await openForm();
    for (let i = 0; i < 4; i++) click('Sätze minus 1');
    expect(val('Sätze')).toBe('1');
    for (let i = 0; i < 12; i++) click('Wiederholungen minus 1');
    expect(val('Wiederholungen')).toBe('0');
    for (let i = 0; i < 10; i++) click('Gewicht minus 2,5 kg');
    expect(val('Gewicht in kg')).toBe('0');
  });
});
