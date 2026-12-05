import { useEffect, useState } from 'preact/hooks';
import { formatDecimal, formatDuration, formatKg, pacePerKm } from '../logic/parse';
import { runSeries, stagnationHint, strengthSeries } from '../logic/progress';
import type { StrengthPoint } from '../logic/progress';
import { listExercises, listWorkouts } from '../model/db';
import type { Exercise, Workout } from '../model/types';
import { ErrorMessage, LOAD_ERROR } from './ErrorMessage';
import { LineChart } from './LineChart';
import { Laurel, Murmelius } from './Murmelius';

function hasData(e: Exercise, workouts: Workout[]): boolean {
  return e.kind === 'run' ? runSeries(e.id, workouts).length > 0 : strengthSeries(e.id, workouts).length > 0;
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
        <>
          <Murmelius pose="warten" />
          <p class="note">Hier erscheint dein Verlauf, sobald du ein Training beendet hast.</p>
        </>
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

  const points = strengthSeries(exercise.id, workouts);
  const isBody = exercise.kind === 'bodyweight';
  const wdh = (n: number) => `${formatDecimal(n)} Wdh`;
  const hint = stagnationHint(
    points.map((p) => ({ date: p.date, value: p.score })),
    new Date(),
  );
  let best = points[0];
  for (const p of points) if (p.score >= best.score) best = p;
  const latest = points[points.length - 1];
  const describe = (p: StrengthPoint) =>
    p.topKg === null ? wdh(p.repsAtTop) : `${formatKg(p.topKg)} × ${formatDecimal(p.repsAtTop)}`;
  const name = exercise.name;
  return (
    <section>
      {back}
      <h1>{name}</h1>
      {hint && (
        <>
          <Murmelius pose={hint === 'Neuer Bestwert' ? 'stark' : 'denken'} />
          <p class="stat">
            {hint === 'Neuer Bestwert' && <Laurel />} {hint}
          </p>
        </>
      )}
      <p class="stat best">
        <Laurel /> Bestwert: {describe(best)}
      </p>
      <p class="stat">Letzter Wert: {describe(latest)}</p>
      {isBody ? (
        <>
          <h2>Wiederholungen</h2>
          <LineChart title={`${name} Wiederholungen`} values={points.map((p) => p.repsAtTop)} format={wdh} better="high" bestWord="Bestwert" />
          <h2>Wiederholungen insgesamt</h2>
          <LineChart title={`${name} Wiederholungen insgesamt`} values={points.map((p) => p.totalReps)} format={wdh} better="high" bestWord="Höchstwert" />
        </>
      ) : (
        <>
          <h2>Gewicht</h2>
          <LineChart title={`${name} Gewicht`} values={points.map((p) => p.topKg ?? 0)} format={formatKg} better="high" bestWord="Bestwert" />
          <h2>Wiederholungen beim schwersten Gewicht</h2>
          <LineChart title={`${name} Wiederholungen beim schwersten Gewicht`} values={points.map((p) => p.repsAtTop)} format={wdh} better="high" bestWord="Höchstwert" />
          <h2>Gesamt gestemmt</h2>
          <LineChart title={`${name} Gesamt gestemmt`} values={points.map((p) => p.totalKg)} format={formatKg} better="high" bestWord="Höchstwert" />
          {latest.totalKg >= 1000 && (
            <p class="stat">{tonnen(latest.totalKg)}</p>
          )}
        </>
      )}
    </section>
  );
}

/** "1 Tonne" in the singular when the rounded value is exactly 1. */
export function tonnen(totalKg: number): string {
  const t = Math.round(totalKg / 100) / 10;
  return t === 1 ? '1 Tonne gestemmt!' : `${formatDecimal(t)} Tonnen gestemmt!`;
}
