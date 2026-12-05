import { useEffect, useRef, useState } from 'preact/hooks';
import { formatDecimal, formatKg } from '../logic/parse';
import { isStronger, lastSetsFor, prefillSets } from '../logic/progress';
import { getOpenWorkout, listWorkouts, saveExercise, saveWorkout } from '../model/db';
import type { Exercise, ExerciseLog, RunLog, SetEntry, Template, Workout } from '../model/types';
import { ErrorMessage, LOAD_ERROR, useGuard } from './ErrorMessage';
import { KIND_LABEL, NewExerciseForm } from './NewExerciseForm';
import { RunEntry } from './RunEntry';
import { Murmelius } from './Murmelius';
import { SetRow } from './SetRow';

/** Adds one exercise to a workout: prefilled sets, or a run placeholder (R14). */
function withExercise(w: Workout, ex: Exercise, history: Workout[]): Workout {
  if (ex.kind === 'run') {
    return {
      ...w,
      runs: [...w.runs, { exerciseId: ex.id, distanceKm: 0, durationSec: 0 }],
    };
  }
  const log: ExerciseLog = {
    exerciseId: ex.id,
    sets: prefillSets(ex.kind, lastSetsFor(ex.id, history), ex.start),
  };
  return { ...w, exercises: [...w.exercises, log] };
}

/** New open workout, from a template or empty ("Frei starten"). Only finished workouts count as history. */
export function newWorkout(template: Template | null, exercises: Exercise[], history: Workout[]): Workout {
  let w: Workout = {
    id: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    finishedAt: null,
    templateId: template?.id ?? null,
    exercises: [],
    runs: [],
  };
  for (const id of template?.exerciseIds ?? []) {
    const ex = exercises.find((e) => e.id === id);
    if (ex) w = withExercise(w, ex, history);
  }
  return w;
}

/** "Letztes Mal: 3 × 10 × 60 kg", or per set when they differ. */
export function lastTimeText(sets: SetEntry[]): string {
  const part = (s: SetEntry) => (s.weightKg === null ? `${s.reps} Wdh` : `${s.reps} × ${formatKg(s.weightKg)}`);
  const first = sets[0];
  const allSame = sets.every((s) => s.reps === first.reps && s.weightKg === first.weightKg);
  return `Letztes Mal: ${allSame ? `${sets.length} × ${part(first)}` : sets.map(part).join(', ')}`;
}

/** Lines like "Bankdrücken: 60 → 62,5 kg" for exercises whose top value rose versus the previous time. */
export function increases(done: Workout, history: Workout[], exercises: Exercise[]): string[] {
  const lines: string[] = [];
  for (const log of done.exercises) {
    const ex = exercises.find((e) => e.id === log.exerciseId);
    const prev = lastSetsFor(log.exerciseId, history);
    if (!ex || !prev || log.sets.length === 0) continue;
    if (ex.kind === 'weight') {
      const top = (s: SetEntry[]) => Math.max(...s.map((x) => x.weightKg ?? 0));
      const before = top(prev);
      const now = top(log.sets);
      if (now > before) lines.push(`${ex.name}: ${formatDecimal(before)} → ${formatDecimal(now)} kg`);
      else if (now === before) {
        const repsAtTop = (sets: SetEntry[]) =>
          Math.max(...sets.filter((x) => (x.weightKg ?? 0) === now).map((x) => x.reps));
        const r0 = repsAtTop(prev);
        const r1 = repsAtTop(log.sets);
        if (r1 > r0) lines.push(`${ex.name}: ${formatDecimal(now)} kg, ${r0} → ${r1} Wdh`);
      }
    } else {
      const top = (s: SetEntry[]) => Math.max(...s.map((x) => x.reps));
      const before = top(prev);
      const now = top(log.sets);
      if (now > before) lines.push(`${ex.name}: ${before} → ${now} Wdh`);
    }
  }
  return lines;
}

/** True when any exercise is stronger than the last time (exercises without an earlier entry are skipped). */
export function hasNewBest(done: Workout, history: Workout[]): boolean {
  return done.exercises.some((log) => {
    const prev = lastSetsFor(log.exerciseId, history);
    return prev !== null && isStronger(log.sets, prev);
  });
}

/** Keeps only sets marked "erledigt" and runs with distance and time (R13, R14). */
function finishedCopy(w: Workout): Workout {
  return {
    ...w,
    finishedAt: new Date().toISOString(),
    exercises: w.exercises
      .map((e) => ({ ...e, sets: e.sets.filter((s) => s.done === true) }))
      .filter((e) => e.sets.length > 0),
    runs: w.runs.filter((r) => r.distanceKm > 0 && r.durationSec > 0),
  };
}

interface Props {
  exercises: Exercise[];
  /** Reloads exercises after a new one was created. */
  onExercisesChange: () => Promise<void>;
  onBackToStart: () => void;
  /** Starts an empty workout (same path as on Home); the screen is then remounted. */
  onStartFree: () => void;
}

interface Summary {
  lines: string[];
  /** Nothing was kept: no set and no run. */
  empty: boolean;
  /** At least one exercise beat its previous finished entry. */
  best: boolean;
}

export function unticked(w: Workout): number {
  return w.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done !== true).length, 0);
}

export function WorkoutScreen({ exercises, onExercisesChange, onBackToStart, onStartFree }: Props) {
  const [workout, setWorkout] = useState<Workout | null | undefined>(undefined);
  const [history, setHistory] = useState<Workout[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const current = useRef<Workout | null>(null);
  /** Set while the finish save runs; changes are ignored so nothing reopens the workout. */
  const finishing = useRef(false);
  const { error, guard } = useGuard();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [open, all] = await Promise.all([getOpenWorkout(), listWorkouts()]);
        if (cancelled) return;
        current.current = open;
        setHistory(all.filter((w) => w.finishedAt !== null));
        setWorkout(open);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Every change is saved immediately. */
  /** Applies a change to the open workout and saves it immediately. Ignored while finishing. */
  function update(fn: (w: Workout) => Workout) {
    const w = current.current;
    if (finishing.current || !w) return;
    const next = fn(w);
    current.current = next;
    setWorkout(next);
    if (unticked(next) === 0) setConfirming(false); // nothing left to ask about
    void guard(() => saveWorkout(next));
  }

  function changeSets(exIndex: number, fn: (sets: SetEntry[]) => SetEntry[]) {
    update((w) => ({
      ...w,
      exercises: w.exercises.map((e, i) => (i === exIndex ? { ...e, sets: fn(e.sets) } : e)),
    }));
  }

  function changeRun(runIndex: number, run: RunLog) {
    update((w) => ({
      ...w,
      runs: w.runs.map((r, i) => (i === runIndex ? run : r)),
    }));
  }

  function addExercise(ex: Exercise) {
    update((w) => withExercise(w, ex, history));
    setPicking(false);
  }

  async function createExercise(ex: Exercise) {
    await saveExercise(ex);
    await onExercisesChange();
    addExercise(ex);
  }

  /** "Training beenden": asks first when sets are not ticked (R13b). */
  function requestFinish() {
    const w = current.current;
    if (!w || finishing.current) return;
    if (unticked(w) > 0) setConfirming(true);
    else void finish(false);
  }

  function finish(markAllDone: boolean) {
    const w = current.current;
    if (!w || finishing.current) return Promise.resolve();
    finishing.current = true;
    const source: Workout = markAllDone
      ? {
          ...w,
          exercises: w.exercises.map((e) => ({
            ...e,
            sets: e.sets.map((s) => ({ ...s, done: true })),
          })),
        }
      : w;
    const done = finishedCopy(source);
    return guard(async () => {
      try {
        await saveWorkout(done);
      } catch (err) {
        finishing.current = false;
        throw err;
      }
      current.current = null;
      setConfirming(false);
      setSummary({
        lines: increases(done, history, exercises),
        empty: done.exercises.length === 0 && done.runs.length === 0,
        best: hasNewBest(done, history),
      });
    });
  }

  if (loadError) return <ErrorMessage message={LOAD_ERROR} />;
  if (workout === undefined) return <p class="note">Lädt…</p>;

  if (summary) {
    return (
      <section>
        <h1>{summary.empty ? 'Training beendet, keine Sätze gespeichert' : 'Training gespeichert'}</h1>
        <div class="finish">
          <Murmelius pose={summary.best ? 'stark' : 'jubeln'} />
        </div>
        {summary.lines.length > 0 && (
          <>
            <h2>Gesteigert</h2>
            <ul class="rows summary">
              {summary.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        )}
        <div class="actions">
          <button type="button" class="big" onClick={onBackToStart}>
            Zurück zum Start
          </button>
        </div>
      </section>
    );
  }

  if (workout === null) {
    return (
      <section>
        <h1>Training</h1>
        <p class="note">Kein offenes Training.</p>
        <ErrorMessage message={error} />
        <div class="actions">
          <button type="button" class="big" onClick={onStartFree}>
            Frei starten
          </button>
        </div>
      </section>
    );
  }

  const nameOf = (id: string) => exercises.find((e) => e.id === id)?.name ?? 'Übung';
  const kindOf = (id: string) => exercises.find((e) => e.id === id)?.kind;
  const inWorkout = new Set([...workout.exercises, ...workout.runs].map((e) => e.exerciseId));
  const available = exercises.filter((e) => !inWorkout.has(e.id));
  const openSets = unticked(workout);

  return (
    <section>
      <h1>Training</h1>
      <div class="sticky-alert">
        <ErrorMessage message={error} />
      </div>
      {workout.exercises.length === 0 && workout.runs.length === 0 && <p class="note">Noch keine Übungen.</p>}

      {workout.exercises.map((log, exIndex) => {
        const headingId = `ex-${log.exerciseId}`;
        const last = lastSetsFor(log.exerciseId, history);
        const bodyweight = kindOf(log.exerciseId) === 'bodyweight';
        return (
          <article key={log.exerciseId} class="exercise" aria-labelledby={headingId}>
            <h2 id={headingId}>{nameOf(log.exerciseId)}</h2>
            {last && <p class="last">{lastTimeText(last)}</p>}
            <ol class="sets">
              {log.sets.map((set, setIndex) => (
                <SetRow
                  key={setIndex}
                  idPrefix={`${headingId}-s${setIndex + 1}`}
                  index={setIndex}
                  set={set}
                  bodyweight={bodyweight}
                  onChange={(s) => changeSets(exIndex, (sets) => sets.map((x, i) => (i === setIndex ? s : x)))}
                />
              ))}
            </ol>
            <button
              type="button"
              class="add-set"
              onClick={() =>
                changeSets(exIndex, (sets) => {
                  const base =
                    sets.length > 0
                      ? sets[sets.length - 1]
                      : prefillSets(
                          bodyweight ? 'bodyweight' : 'weight',
                          null,
                          exercises.find((e) => e.id === log.exerciseId)?.start,
                        )[0];
                  return [...sets, { reps: base.reps, weightKg: base.weightKg }];
                })
              }
            >
              + Satz
            </button>
          </article>
        );
      })}

      {workout.runs.map((run, runIndex) => {
        const headingId = `run-${run.exerciseId}`;
        return (
          <article key={run.exerciseId} class="exercise" aria-labelledby={headingId}>
            <h2 id={headingId}>{nameOf(run.exerciseId)}</h2>
            <RunEntry run={run} idPrefix={headingId} onChange={(r) => changeRun(runIndex, r)} />
          </article>
        );
      })}

      <div class="actions">
        <button type="button" class="big" aria-expanded={picking} onClick={() => setPicking(!picking)}>
          + Übung
        </button>
      </div>

      {picking && (
        <div class="panel">
          <h2>Übung hinzufügen</h2>
          {available.length > 0 && (
            <ul class="cards">
              {available.map((ex) => (
                <li key={ex.id}>
                  <button
                    type="button"
                    class="card"
                    aria-label={`${ex.name} hinzufügen`}
                    onClick={() => addExercise(ex)}
                  >
                    <span class="card-title">{ex.name}</span>
                    <span class="card-sub">{KIND_LABEL[ex.kind]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <h2>Neue Übung</h2>
          <NewExerciseForm onCreate={createExercise} />
          <button type="button" onClick={() => setPicking(false)}>
            Abbrechen
          </button>
        </div>
      )}

      {confirming && openSets > 0 ? (
        <FinishCheck
          count={openSets}
          onAllDone={() => finish(true)}
          onOnlyTicked={() => finish(false)}
          onContinue={() => setConfirming(false)}
        />
      ) : (
        <div class="actions">
          <button type="button" class="big" onClick={requestFinish}>
            Training beenden
          </button>
        </div>
      )}
    </section>
  );
}

interface FinishCheckProps {
  count: number;
  onAllDone: () => void;
  onOnlyTicked: () => void;
  onContinue: () => void;
}

/** Neutral step before finishing when sets are not ticked (R13b). */
function FinishCheck({ count, onAllDone, onOnlyTicked, onContinue }: FinishCheckProps) {
  const text = count === 1 ? '1 Satz ist nicht abgehakt.' : `${count} Sätze sind nicht abgehakt.`;
  return (
    <div class="panel" role="group" aria-label="Training beenden">
      <p class="finish-check">{text}</p>
      <div class="actions">
        <button type="button" class="big primary" onClick={onAllDone}>
          Alle als erledigt speichern
        </button>
        <button type="button" class="big" onClick={onOnlyTicked}>
          Nur abgehakte speichern
        </button>
        <button type="button" class="big" onClick={onContinue}>
          Weiter trainieren
        </button>
      </div>
    </div>
  );
}
