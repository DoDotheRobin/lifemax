import type { Exercise, Template } from '../model/types';

interface Props {
  templates: Template[];
  exercises: Exercise[];
  onEditTemplates: () => void;
  /** Task 4 passes this to start a workout from a template. Without it the cards are plain display. */
  onStart?: (template: Template) => void;
}

export function Home({ templates, exercises, onEditTemplates, onStart }: Props) {
  const nameOf = (id: string) => exercises.find((e) => e.id === id)?.name ?? '';
  return (
    <section>
      <h1>Start</h1>
      {templates.length === 0 && <p class="note">Noch keine Vorlagen.</p>}
      <ul class="cards">
        {templates.map((t) => {
          const content = (
            <>
              <span class="card-title">{t.name}</span>
              <span class="card-sub">
                {t.exerciseIds.map(nameOf).filter(Boolean).join(', ')}
              </span>
            </>
          );
          return (
            <li key={t.id}>
              {onStart ? (
                <button type="button" class="card" onClick={() => onStart(t)}>
                  {content}
                </button>
              ) : (
                <div class="card">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      <div class="actions">
        <button type="button" onClick={onEditTemplates}>
          Vorlagen bearbeiten
        </button>
      </div>
    </section>
  );
}
