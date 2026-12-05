import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sayingOfDay } from '../../src/logic/sayings';
import { closeDb, saveExercise, saveTemplate, saveWorkout } from '../../src/model/db';
import type { Workout } from '../../src/model/types';
import { App } from '../../src/ui/App';

const DAY = 86400000;
const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString();

function w(id: string, daysAgo: number, reps: number, kg: number, n = 1): Workout {
  return {
    id,
    startedAt: iso(daysAgo),
    finishedAt: iso(daysAgo),
    templateId: null,
    exercises: [{ exerciseId: 'e1', sets: Array.from({ length: n }, () => ({ reps, weightKg: kg })) }],
    runs: [],
  };
}

beforeEach(async () => {
  await closeDb();
  globalThis.indexedDB = new IDBFactory();
});
afterEach(cleanup);

const pose = (c: Element) => c.querySelector('.murmelius')?.className ?? '';
const nav = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('Murmelius on screens', () => {
  it('Home shows normal pose with the saying of the day', async () => {
    const { container } = render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    expect(pose(container)).toContain('murmelius--normal');
    expect(screen.getByText(sayingOfDay(new Date()))).toBeTruthy();
  });

  it('finish shows jubeln, or stark with a new best', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveTemplate({ id: 't1', name: 'Push', exerciseIds: ['e1'] });
    await saveWorkout(w('old', 5, 10, 100));
    const { container } = render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Push/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Satz 1 erledigt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Training beenden' }));
    await screen.findByText('Training gespeichert');
    expect(pose(container)).toContain('murmelius--jubeln');
  });

  it('finish shows stark when an exercise got stronger', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveTemplate({ id: 't1', name: 'Push', exerciseIds: ['e1'] });
    await saveWorkout(w('old', 5, 10, 100));
    const { container } = render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Push/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Gewicht plus 2,5 kg, Satz 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Satz 1 erledigt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Training beenden' }));
    await screen.findByText('Training gespeichert');
    expect(pose(container)).toContain('murmelius--stark');
  });

  it('progress: no data -> warten', async () => {
    const { container } = render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    await screen.findByText(/Hier erscheint dein Verlauf/);
    expect(pose(container)).toContain('murmelius--warten');
  });

  it('progress detail shows stark and laurel on new best, denken on stagnation, tonnes line', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    await saveWorkout(w('a', 14, 6, 60));
    await saveWorkout(w('b', 7, 6, 60));
    await saveWorkout(w('c', 1, 8, 60, 4)); // 1920 kg
    const { container } = render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    fireEvent.click(await screen.findByRole('button', { name: 'Bankdrücken' }));
    await screen.findByText('Neuer Bestwert');
    expect(pose(container)).toContain('murmelius--stark');
    expect(container.querySelector('svg.laurel')).not.toBeNull();
    expect(screen.getByText('1,9 Tonnen gestemmt!')).toBeTruthy();
  });

  it('progress detail shows denken on stagnation', async () => {
    await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
    for (const [i, d] of [40, 33, 26, 5].entries()) await saveWorkout(w(`w${i}`, d, 8, 60));
    const { container } = render(<App />);
    await screen.findByText('Start', { selector: 'h1' });
    nav('Fortschritt');
    fireEvent.click(await screen.findByRole('button', { name: 'Bankdrücken' }));
    await screen.findByText(/^Seit \d+ Wochen gleich$/);
    expect(pose(container)).toContain('murmelius--denken');
    expect(screen.queryByText(/Tonnen/)).toBeNull();
  });
});
