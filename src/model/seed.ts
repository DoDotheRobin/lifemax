import {
  listExercises,
  listTemplates,
  listWorkouts,
  saveExercise,
  saveTemplate,
} from './db';
import type { Exercise, ExerciseKind } from './types';

function exercise(name: string, kind: ExerciseKind): Exercise {
  return { id: crypto.randomUUID(), name, kind };
}

/** Creates the three example templates, only when nothing exists yet (R9). */
export async function seedIfEmpty(): Promise<void> {
  const [exercises, templates, workouts] = await Promise.all([
    listExercises(),
    listTemplates(),
    listWorkouts(),
  ]);
  if (exercises.length > 0 || templates.length > 0 || workouts.length > 0) return;

  const upper = [
    exercise('Bankdrücken', 'weight'),
    exercise('Klimmzüge', 'bodyweight'),
    exercise('Schulterdrücken', 'weight'),
  ];
  const lower = [
    exercise('Kniebeuge', 'weight'),
    exercise('Kreuzheben', 'weight'),
    exercise('Ausfallschritte', 'bodyweight'),
  ];
  const run = [exercise('Lauf 5 km', 'run')];

  for (const e of [...upper, ...lower, ...run]) await saveExercise(e);
  const groups: [string, Exercise[]][] = [
    ['Oberkörper', upper],
    ['Unterkörper', lower],
    ['Lauf', run],
  ];
  for (const [name, list] of groups) {
    await saveTemplate({ id: crypto.randomUUID(), name, exerciseIds: list.map((e) => e.id) });
  }
}
