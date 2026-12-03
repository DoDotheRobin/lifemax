import { useState } from 'preact/hooks';
import type { Exercise, ExerciseKind } from '../model/types';
import { ErrorMessage, useGuard } from './ErrorMessage';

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
  const { error, guard } = useGuard();

  async function submit(e: Event) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    await guard(async () => {
      await onCreate({ id: crypto.randomUUID(), name: trimmed, kind });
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
      <button type="submit">Übung anlegen</button>
      <ErrorMessage message={error} />
    </form>
  );
}
