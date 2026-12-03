import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { backupHintText } from '../logic/backup';
import { getMeta, getOpenWorkout, listExercises, listTemplates, listWorkouts, saveWorkout } from '../model/db';
import { seedIfEmpty } from '../model/seed';
import type { Exercise, Template } from '../model/types';
import { BrowserNotice, BrowserStartConfirm, isBrowserMode } from './BrowserNotice';
import { ErrorMessage, LOAD_ERROR, useGuard } from './ErrorMessage';
import { Home } from './Home';
import { Progress } from './Progress';
import { Settings } from './Settings';
import { Templates } from './Templates';
import { newWorkout, WorkoutScreen } from './Workout';

type Screen = 'start' | 'templates' | 'training' | 'progress' | 'backup';

/** Visible labels carry soft hyphens so narrow phones break only there; `name` is the accessible name. */
const NAV: { screen: Screen; name: string; label: string }[] = [
  { screen: 'start', name: 'Start', label: 'Start' },
  { screen: 'training', name: 'Training', label: 'Trai­ning' },
  { screen: 'progress', name: 'Fortschritt', label: 'Fort­schritt' },
  { screen: 'backup', name: 'Backup', label: 'Backup' },
];

/** Remounts the whole app after an import so every screen loads the new data. */
export function App() {
  const [generation, setGeneration] = useState(0);
  const [imported, setImported] = useState(false);
  return (
    <AppInner
      key={generation}
      imported={imported}
      onImported={() => {
        setImported(true);
        setGeneration((g) => g + 1);
      }}
    />
  );
}

function AppInner({ imported, onImported }: { imported: boolean; onImported: () => void }) {
  const [screen, setScreen] = useState<Screen>(imported ? 'backup' : 'start');
  const [notice, setNotice] = useState<string | null>(imported ? 'Daten geladen' : null);
  const [backupHint, setBackupHint] = useState<string | null>(null);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [hasOpenWorkout, setHasOpenWorkout] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [workoutKey, setWorkoutKey] = useState(0);
  const [browserMode] = useState(isBrowserMode);
  /** Browser mode: a new workout waits for "Trotzdem hier im Browser eintragen". */
  const [pendingStart, setPendingStart] = useState<{ template: Template | null } | null>(null);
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
        const [t, e, open, meta, workouts] = await Promise.all([
          listTemplates(),
          listExercises(),
          getOpenWorkout(),
          getMeta(),
          listWorkouts(),
        ]);
        if (cancelled) return;
        setTemplates(t);
        setExercises(e);
        setHasOpenWorkout(open !== null);
        setBackupHint(backupHintText(meta, workouts, new Date()));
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
    setNotice(null);
    setPendingStart(null);
    if (next === 'start') {
      Promise.all([getOpenWorkout(), getMeta(), listWorkouts()])
        .then(([open, meta, workouts]) => {
          setHasOpenWorkout(open !== null);
          setBackupHint(backupHintText(meta, workouts, new Date()));
        })
        .catch(() => setLoadError(true));
    }
  }

  async function start(template: Template | null, confirmed = false) {
    if (starting.current) return; // ignore a double tap
    starting.current = true;
    await guard(async () => {
      // Never two open workouts: an open one is continued instead.
      if ((await getOpenWorkout()) === null) {
        if (browserMode && !confirmed) {
          setPendingStart({ template });
          return;
        }
        await saveWorkout(newWorkout(template, exercises, await listWorkouts()));
      }
      setPendingStart(null);
      setHasOpenWorkout(true);
      setWorkoutKey((k) => k + 1); // remount the workout screen so it loads the open workout
      setScreen('training');
    });
    starting.current = false;
  }

  // Templates screen belongs to the "Start" tab.
  const activeTab: Screen = screen === 'templates' ? 'start' : screen;

  const browserNote = browserMode ? <BrowserNotice /> : null;

  let content;
  if (loadError) {
    content = <ErrorMessage message={LOAD_ERROR} />;
  } else if (templates === null) {
    content = <p class="note">Lädt…</p>;
  } else if (pendingStart && (screen === 'start' || screen === 'training')) {
    content = (
      <section>
        {browserNote}
        <ErrorMessage message={error} />
        <BrowserStartConfirm
          onConfirm={() => void start(pendingStart.template, true)}
          onCancel={() => setPendingStart(null)}
        />
      </section>
    );
  } else if (screen === 'start') {
    content = (
      <>
        {browserNote && <section>{browserNote}</section>}
        <ErrorMessage message={error} />
        <Home
          templates={templates}
          exercises={exercises}
          onEditTemplates={() => setScreen('templates')}
          onStart={start}
          onStartFree={() => start(null)}
          hasOpenWorkout={hasOpenWorkout}
          onContinue={() => setScreen('training')}
          backupHint={backupHint}
          onOpenBackup={() => go('backup')}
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
        {browserNote && <section>{browserNote}</section>}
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
  } else if (screen === 'progress') {
    content = <Progress />;
  } else {
    content = <Settings onImported={onImported} notice={notice} />;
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
            aria-label={n.label === n.name ? undefined : n.name}
            onClick={() => go(n.screen)}
          >
            {n.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
