import { useEffect, useState } from 'preact/hooks';
import { formatDecimal, formatDuration, formatKg, pacePerKm } from '../logic/parse';
import { runSeries, stagnationHint, weightSeries } from '../logic/progress';
import { listExercises, listWorkouts } from '../model/db';
import type { Exercise, Workout } from '../model/types';
import { ErrorMessage, LOAD_ERROR } from './ErrorMessage';
import { LineChart } from './LineChart';

function hasData(e: Exercise, workouts: Workout[]): boolean {
  return e.kind === 'run' ? runSeries(e.id, workouts).length > 0 : weightSeries(e.id, workouts).length > 0;
}

export function Progress() {
  const [data, setData] = useState<{ exercises: Exercise[]; workouts: Workout[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listExercises(), listWorkouts()])
      .then(([exercises, workouts]) => {
        if (!cancelled) setData({ exercises, workouts });
      })
      .catch(() => {
        if (!cancelled) setError(LOAD_ERROR);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <ErrorMessage message={error} />;
  if (!data) return <p class="note">Lädt…</p>;

  const withData = data.exercises.filter((e) => hasData(e, data.workouts));
  const open = withData.find((e) => e.id === openId);

  if (open) {
    return <Detail exercise={open} workouts={data.workouts} onBack={() => setOpenId(null)} />;
  }

  return (
    <section>
      <h1>Fortschritt</h1>
      {withData.length === 0 ? (
        <p class="note">Hier erscheint dein Verlauf, sobald du ein Training beendet hast.</p>
      ) : (
        <ul class="cards">
          {withData.map((e) => (
            <li key={e.id}>
              <button type="button" class="card" onClick={() => setOpenId(e.id)}>
                <span class="card-title">{e.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Detail({
  exercise,
  workouts,
  onBack,
}: {
  exercise: Exercise;
  workouts: Workout[];
  onBack: () => void;
}) {
  const back = (
    <div class="actions">
      <button type="button" onClick={onBack}>
        Zurück
      </button>
    </div>
  );

  if (exercise.kind === 'run') {
    const series = runSeries(exercise.id, workouts);
    const times = series.map((r) => r.durationSec);
    const latest = series[series.length - 1];
    return (
      <section>
        {back}
        <h1>{exercise.name}</h1>
        <p class="stat">Bestzeit: {formatDuration(Math.min(...times))}</p>
        <p class="stat">Letzte Zeit: {formatDuration(latest.durationSec)}</p>
        <p class="stat">Tempo: {pacePerKm(latest.distanceKm, latest.durationSec)}</p>
        <LineChart title={exercise.name} values={times} format={formatDuration} better="low" bestWord="Bestzeit" />
      </section>
    );
  }

  const series = weightSeries(exercise.id, workouts);
  const values = series.map((p) => p.value);
  const format = exercise.kind === 'bodyweight' ? (n: number) => `${formatDecimal(n)} Wdh` : formatKg;
  const hint = stagnationHint(series, new Date());
  return (
    <section>
      {back}
      <h1>{exercise.name}</h1>
      {hint && <p class="stat">{hint}</p>}
      <p class="stat">Bestwert: {format(Math.max(...values))}</p>
      <p class="stat">Letzter Wert: {format(values[values.length - 1])}</p>
      <LineChart title={exercise.name} values={values} format={format} better="high" bestWord="Bestwert" />
    </section>
  );
}
