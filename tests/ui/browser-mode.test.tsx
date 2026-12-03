import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../src/ui/App';
import { closeDb, listWorkouts, saveExercise, saveTemplate, saveWorkout } from '../../src/model/db';
import { isBrowserMode } from '../../src/ui/BrowserNotice';
import { stubDisplayMode } from '../setup';

const NOTICE =
  'Du bist im Browser. Deine Trainings sind in der Lifemax App auf dem Home-Bildschirm. Bitte öffne sie dort.';

function setIosStandalone(value: boolean | undefined) {
  if (value === undefined) delete (navigator as unknown as Record<string, unknown>).standalone;
  else Object.defineProperty(navigator, 'standalone', { value, configurable: true });
}

beforeEach(async () => {
  await closeDb();
  globalThis.indexedDB = new IDBFactory();
  stubDisplayMode(false); // Safari tab
  setIosStandalone(undefined);
});

afterEach(() => {
  cleanup();
  stubDisplayMode(true);
  setIosStandalone(undefined);
});

async function seed() {
  await saveExercise({ id: 'e1', name: 'Bankdrücken', kind: 'weight' });
  await saveTemplate({ id: 't1', name: 'Push', exerciseIds: ['e1'] });
}

const nav = () => within(screen.getByRole('navigation'));

describe('display mode detection', () => {
  it('is browser mode only when neither display-mode nor navigator.standalone says installed', () => {
    expect(isBrowserMode()).toBe(true);
    setIosStandalone(true);
    expect(isBrowserMode()).toBe(false);
    setIosStandalone(undefined);
    stubDisplayMode(true);
    expect(isBrowserMode()).toBe(false);
  });

  it('installed app shows no browser notice', async () => {
    stubDisplayMode(true);
    await seed();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Push/ }));
    await screen.findByRole('button', { name: 'Training beenden' });
    expect(screen.queryByText(NOTICE)).toBeNull();
    expect(await listWorkouts()).toHaveLength(1);
  });

  it('navigator.standalone (iOS) counts as installed', async () => {
    setIosStandalone(true);
    await seed();
    render(<App />);
    await screen.findByRole('button', { name: /^Push/ });
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});

describe('browser mode (Safari tab)', () => {
  it('shows the notice on Start and Training, not on the other tabs', async () => {
    await seed();
    render(<App />);
    await screen.findByRole('button', { name: /^Push/ });
    expect(screen.getByText(NOTICE)).toBeTruthy();
    fireEvent.click(nav().getByRole('button', { name: 'Training' }));
    await screen.findByText('Kein offenes Training.');
    expect(screen.getByText(NOTICE)).toBeTruthy();
    fireEvent.click(nav().getByRole('button', { name: 'Backup' }));
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it('a template asks first; "Abbrechen" starts nothing', async () => {
    await seed();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Push/ }));
    const cancel = await screen.findByRole('button', { name: 'Abbrechen' });
    expect(screen.getByRole('button', { name: 'Trotzdem hier im Browser eintragen' })).toBeTruthy();
    expect(screen.getByText(NOTICE)).toBeTruthy();
    fireEvent.click(cancel);
    await screen.findByRole('button', { name: /^Push/ });
    expect(screen.queryByRole('button', { name: 'Trotzdem hier im Browser eintragen' })).toBeNull();
    expect(await listWorkouts()).toHaveLength(0);
  });

  it('a template starts after "Trotzdem hier im Browser eintragen"', async () => {
    await seed();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Push/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Trotzdem hier im Browser eintragen' }));
    await screen.findByRole('article', { name: 'Bankdrücken' });
    expect(screen.getByText(NOTICE)).toBeTruthy();
    const all = await listWorkouts();
    expect(all).toHaveLength(1);
    expect(all[0].templateId).toBe('t1');
  });

  it('"Frei starten" on Start and on Training asks first', async () => {
    await seed();
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Frei starten' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Abbrechen' }));
    expect(await listWorkouts()).toHaveLength(0);

    fireEvent.click(nav().getByRole('button', { name: 'Training' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Frei starten' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Trotzdem hier im Browser eintragen' }));
    await screen.findByRole('button', { name: 'Training beenden' });
    const all = await listWorkouts();
    expect(all).toHaveLength(1);
    expect(all[0].templateId).toBeNull();
  });

  it('continuing an open workout needs no confirmation', async () => {
    await seed();
    await saveWorkout({
      id: 'open',
      startedAt: '2026-01-08T10:00:00.000Z',
      finishedAt: null,
      templateId: 't1',
      exercises: [{ exerciseId: 'e1', sets: [{ reps: 5, weightKg: 30 }] }],
      runs: [],
    });
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Training fortsetzen' }));
    await screen.findByRole('article', { name: 'Bankdrücken' });
    expect(screen.queryByRole('button', { name: 'Trotzdem hier im Browser eintragen' })).toBeNull();
  });
});
