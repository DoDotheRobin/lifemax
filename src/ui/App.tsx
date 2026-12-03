import { useCallback, useEffect, useState } from 'preact/hooks';
import { listExercises, listTemplates } from '../model/db';
import { seedIfEmpty } from '../model/seed';
import type { Exercise, Template } from '../model/types';
import { ErrorMessage, LOAD_ERROR } from './ErrorMessage';
import { Home } from './Home';
import { Templates } from './Templates';

type Screen = 'start' | 'templates' | 'training' | 'progress' | 'backup';

const NAV: { screen: Screen; label: string }[] = [
  { screen: 'start', label: 'Start' },
  { screen: 'training', label: 'Training' },
  { screen: 'progress', label: 'Fortschritt' },
  { screen: 'backup', label: 'Backup' },
];

export function App() {
  const [screen, setScreen] = useState<Screen>('start');
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loadError, setLoadError] = useState(false);

  const reload = useCallback(async () => {
    const [t, e] = await Promise.all([listTemplates(), listExercises()]);
    setTemplates(t);
    setExercises(e);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await seedIfEmpty();
        const [t, e] = await Promise.all([listTemplates(), listExercises()]);
        if (cancelled) return;
        setTemplates(t);
        setExercises(e);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Templates screen belongs to the "Start" tab.
  const activeTab: Screen = screen === 'templates' ? 'start' : screen;

  let content;
  if (loadError) {
    content = <ErrorMessage message={LOAD_ERROR} />;
  } else if (templates === null) {
    content = <p class="note">Lädt…</p>;
  } else if (screen === 'start') {
    content = (
      <Home
        templates={templates}
        exercises={exercises}
        onEditTemplates={() => setScreen('templates')}
      />
    );
  } else if (screen === 'templates') {
    content = (
      <Templates
        templates={templates}
        exercises={exercises}
        onChange={reload}
        onBack={() => setScreen('start')}
      />
    );
  } else {
    // Placeholders; Tasks 4 and 5 replace these.
    const text: Record<string, string> = {
      training: 'Training',
      progress: 'Fortschritt',
      backup: 'Backup',
    };
    content = (
      <section>
        <h1>{text[screen]}</h1>
        <p class="note">Dieser Bereich folgt.</p>
      </section>
    );
  }

  return (
    <div class="app">
      <main>{content}</main>
      <nav class="bottom-nav" aria-label="Hauptnavigation">
        {NAV.map((n) => (
          <button
            key={n.screen}
            type="button"
            class={activeTab === n.screen ? 'nav-btn active' : 'nav-btn'}
            aria-current={activeTab === n.screen ? 'page' : undefined}
            onClick={() => setScreen(n.screen)}
          >
            {n.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
