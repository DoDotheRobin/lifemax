import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { getOpenWorkout, listExercises, listTemplates, listWorkouts, saveWorkout } from '../model/db';
import { seedIfEmpty } from '../model/seed';
import type { Exercise, Template } from '../model/types';
import { ErrorMessage, LOAD_ERROR, useGuard } from './ErrorMessage';
import { Home } from './Home';
import { Templates } from './Templates';
import { newWorkout, WorkoutScreen } from './Workout';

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
  const [hasOpenWorkout, setHasOpenWorkout] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [workoutKey, setWorkoutKey] = useState(0);
  const starting = useRef(false);
  const { error, guard } = useGuard();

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
        const [t, e, open] = await Promise.all([listTemplates(), listExercises(), getOpenWorkout()]);
        if (cancelled) return;
        setTemplates(t);
        setExercises(e);
        setHasOpenWorkout(open !== null);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function go(next: Screen) {
    setScreen(next);
    if (next === 'start') {
      getOpenWorkout()
        .then((open) => setHasOpenWorkout(open !== null))
        .catch(() => setLoadError(true));
    }
  }

  async function start(template: Template | null) {
    if (starting.current) return; // ignore a double tap
    starting.current = true;
    await guard(async () => {
      // Never two open workouts: an open one is continued instead.
      if ((await getOpenWorkout()) === null) {
        await saveWorkout(newWorkout(template, exercises, await listWorkouts()));
      }
      setHasOpenWorkout(true);
      setWorkoutKey((k) => k + 1); // remount the workout screen so it loads the open workout
      setScreen('training');
    });
    starting.current = false;
  }

  // Templates screen belongs to the "Start" tab.
  const activeTab: Screen = screen === 'templates' ? 'start' : screen;

  let content;
  if (loadError) {
    content = <ErrorMessage message={LOAD_ERROR} />;
  } else if (templates === null) {
    content = <p class="note">Lädt…</p>;
  } else if (screen === 'start') {
    content = (
      <>
        <ErrorMessage message={error} />
        <Home
          templates={templates}
          exercises={exercises}
          onEditTemplates={() => setScreen('templates')}
          onStart={start}
          onStartFree={() => start(null)}
          hasOpenWorkout={hasOpenWorkout}
          onContinue={() => setScreen('training')}
        />
      </>
    );
  } else if (screen === 'templates') {
    content = (
      <Templates
        templates={templates}
        exercises={exercises}
        onChange={reload}
        onBack={() => go('start')}
      />
    );
  } else if (screen === 'training') {
    content = (
      <>
        <ErrorMessage message={error} />
        <WorkoutScreen
          key={workoutKey}
          exercises={exercises}
          onExercisesChange={reload}
          onBackToStart={() => go('start')}
          onStartFree={() => start(null)}
        />
      </>
    );
  } else {
    // Placeholders; Task 5 replaces these.
    const text: Record<string, string> = {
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
            onClick={() => go(n.screen)}
          >
            {n.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
