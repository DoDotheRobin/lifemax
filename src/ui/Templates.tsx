import { useState } from 'preact/hooks';
import { deleteTemplate, saveExercise, saveTemplate } from '../model/db';
import type { Exercise, ExerciseKind, Template } from '../model/types';
import { ErrorMessage, useGuard } from './ErrorMessage';

interface Props {
  templates: Template[];
  exercises: Exercise[];
  /** Reloads data from the database after a change. */
  onChange: () => Promise<void>;
  onBack: () => void;
}

const KIND_LABEL: Record<ExerciseKind, string> = {
  weight: 'Gewicht',
  bodyweight: 'Körpergewicht',
  run: 'Lauf',
};
const KINDS: ExerciseKind[] = ['weight', 'bodyweight', 'run'];

export function Templates({ templates, exercises, onChange, onBack }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');

  const selected = templates.find((t) => t.id === selectedId) ?? null;

  const { error, guard } = useGuard();

  async function createTemplate(e: Event) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    await guard(async () => {
      const t: Template = { id: crypto.randomUUID(), name, exerciseIds: [] };
      await saveTemplate(t);
      await onChange();
      setNewName('');
      setSelectedId(t.id);
    });
  }

  if (selected) {
    return (
      <TemplateEditor
        key={selected.id}
        template={selected}
        exercises={exercises}
        onChange={onChange}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  return (
    <section>
      <h1>Vorlagen</h1>
      <ul class="cards">
        {templates.map((t) => (
          <li key={t.id}>
            <button type="button" class="card" onClick={() => setSelectedId(t.id)}>
              <span class="card-title">{t.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <form class="panel" onSubmit={createTemplate}>
        <label for="new-template-name">Name der neuen Vorlage</label>
        <input
          id="new-template-name"
          type="text"
          value={newName}
          onInput={(e) => setNewName((e.currentTarget as HTMLInputElement).value)}
        />
        <button type="submit">Vorlage anlegen</button>
        <ErrorMessage message={error} />
      </form>
      <div class="actions">
        <button type="button" onClick={onBack}>
          Zurück zum Start
        </button>
      </div>
    </section>
  );
}

interface EditorProps {
  template: Template;
  exercises: Exercise[];
  onChange: () => Promise<void>;
  onBack: () => void;
}

function TemplateEditor({ template, exercises, onChange, onBack }: EditorProps) {
  const [name, setName] = useState(template.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exName, setExName] = useState('');
  const [exKind, setExKind] = useState<ExerciseKind>('weight');

  const inTemplate = template.exerciseIds
    .map((id) => exercises.find((e) => e.id === id))
    .filter((e): e is Exercise => e !== undefined);
  const available = exercises.filter((e) => !template.exerciseIds.includes(e.id));

  const { error, guard } = useGuard();

  function update(patch: Partial<Template>) {
    return guard(async () => {
      await saveTemplate({ ...template, ...patch });
      await onChange();
    });
  }

  async function rename(e: Event) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    await update({ name: trimmed });
  }

  async function createExercise(e: Event) {
    e.preventDefault();
    const trimmed = exName.trim();
    if (!trimmed) return;
    await guard(async () => {
      const ex: Exercise = { id: crypto.randomUUID(), name: trimmed, kind: exKind };
      await saveExercise(ex);
      await saveTemplate({ ...template, exerciseIds: [...template.exerciseIds, ex.id] });
      await onChange();
      setExName('');
    });
  }

  function remove() {
    return guard(async () => {
      await deleteTemplate(template.id);
      await onChange();
      onBack();
    });
  }

  return (
    <section>
      <h1>{template.name}</h1>
      <ErrorMessage message={error} />

      <form class="panel" onSubmit={rename}>
        <label for="template-name">Name der Vorlage</label>
        <input
          id="template-name"
          type="text"
          value={name}
          onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)}
        />
        <button type="submit">Name speichern</button>
      </form>

      <h2>Übungen</h2>
      {inTemplate.length === 0 && <p class="note">Noch keine Übungen.</p>}
      <ul class="rows">
        {inTemplate.map((ex) => (
          <li key={ex.id} class="row">
            <span>
              {ex.name} ({KIND_LABEL[ex.kind]})
            </span>
            <button
              type="button"
              aria-label={`${ex.name} entfernen`}
              onClick={() => update({ exerciseIds: template.exerciseIds.filter((id) => id !== ex.id) })}
            >
              Entfernen
            </button>
          </li>
        ))}
      </ul>

      {available.length > 0 && (
        <>
          <h2>Vorhandene Übung hinzufügen</h2>
          <ul class="rows">
            {available.map((ex) => (
              <li key={ex.id} class="row">
                <span>
                  {ex.name} ({KIND_LABEL[ex.kind]})
                </span>
                <button
                  type="button"
                  aria-label={`${ex.name} hinzufügen`}
                  onClick={() => update({ exerciseIds: [...template.exerciseIds, ex.id] })}
                >
                  Hinzufügen
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Neue Übung</h2>
      <form class="panel" onSubmit={createExercise}>
        <label for="exercise-name">Name der neuen Übung</label>
        <input
          id="exercise-name"
          type="text"
          value={exName}
          onInput={(e) => setExName((e.currentTarget as HTMLInputElement).value)}
        />
        <div class="kinds" role="group" aria-label="Art der Übung">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              class={exKind === k ? 'choice selected' : 'choice'}
              aria-pressed={exKind === k}
              onClick={() => setExKind(k)}
            >
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <button type="submit">Übung anlegen</button>
      </form>

      <h2>Vorlage löschen</h2>
      {confirmDelete ? (
        <div class="panel" role="alertdialog" aria-label="Löschen bestätigen">
          <p>Vorlage wirklich löschen? Bisherige Trainings und Übungen bleiben erhalten.</p>
          <button type="button" onClick={remove}>
            Ja, löschen
          </button>
          <button type="button" onClick={() => setConfirmDelete(false)}>
            Abbrechen
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmDelete(true)}>
          Vorlage löschen
        </button>
      )}

      <div class="actions">
        <button type="button" onClick={onBack}>
          Zurück zur Liste
        </button>
      </div>
    </section>
  );
}
