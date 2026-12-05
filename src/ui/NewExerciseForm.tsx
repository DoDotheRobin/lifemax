import { useState } from 'preact/hooks';
import type { Exercise, ExerciseKind } from '../model/types';
import { ErrorMessage, useGuard } from './ErrorMessage';
import { StartStepper } from './StartStepper';

export const KIND_LABEL: Record<ExerciseKind, string> = {
  weight: 'Gewicht',
  bodyweight: 'Körpergewicht',
  run: 'Lauf',
};
const KINDS: ExerciseKind[] = ['weight', 'bodyweight', 'run'];

interface Props {
  /** Saves the new exercise (and whatever else the caller needs). Errors show a neutral message. */
  onCreate: (exercise: Exercise) => Promise<void>;
}

/** Form for a new exercise: name plus kind. Used by Vorlagen and by the running workout. */
export function NewExerciseForm({ onCreate }: Props) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ExerciseKind>('weight');
  const [sets, setSets] = useState(3);
  const [reps, setReps] = useState(10);
  const [weightKg, setWeightKg] = useState(20);
  const { error, guard } = useGuard();

  async function submit(e: Event) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    await guard(async () => {
      const exercise: Exercise = {
        id: crypto.randomUUID(),
        name: trimmed,
        kind,
      };
      if (kind !== 'run')
        exercise.start = {
          sets,
          reps,
          weightKg: kind === 'weight' ? weightKg : null,
        };
      await onCreate(exercise);
      setName('');
    });
  }

  return (
    <form class="panel" onSubmit={submit}>
      <label for="exercise-name">Name der neuen Übung</label>
      <input
        id="exercise-name"
        type="text"
        value={name}
        onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
      />
      <div class="kinds" role="group" aria-label="Art der Übung">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            class={kind === k ? 'choice selected' : 'choice'}
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
          >
            {KIND_LABEL[k]}
          </button>
        ))}
      </div>
      {kind !== 'run' && (
        <div class="start-values" role="group" aria-labelledby="start-values-title">
          <p class="start-values-title" id="start-values-title">
            Startwerte
          </p>
          <StartStepper
            id="start-sets"
            unit="Sätze"
            accessibleName="Sätze"
            value={sets}
            min={1}
            step={1}
            integer
            stepLabel="1"
            hint="Bitte eine ganze Zahl ab 1 eingeben"
            onChange={setSets}
          />
          <StartStepper
            id="start-reps"
            unit="Wdh"
            accessibleName="Wiederholungen"
            value={reps}
            min={0}
            step={1}
            integer
            stepLabel="1"
            hint="Bitte eine ganze Zahl eingeben"
            onChange={setReps}
          />
          {kind === 'weight' && (
            <StartStepper
              id="start-kg"
              unit="kg"
              accessibleName="Gewicht in kg"
              buttonName="Gewicht"
              stepUnit=" kg"
              value={weightKg}
              min={0}
              step={2.5}
              integer={false}
              stepLabel="2,5"
              hint="Bitte eine Zahl eingeben, z.B. 62,5"
              onChange={setWeightKg}
            />
          )}
        </div>
      )}
      <button type="submit">Übung anlegen</button>
      <ErrorMessage message={error} />
    </form>
  );
}
