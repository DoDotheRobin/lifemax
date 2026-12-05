import { sayingOfDay } from '../logic/sayings';
import type { Exercise, Template } from '../model/types';
import { Murmelius } from './Murmelius';

interface Props {
  templates: Template[];
  exercises: Exercise[];
  onEditTemplates: () => void;
  /** Starts a workout from a template. Without it the cards are plain display. */
  onStart?: (template: Template) => void;
  /** Starts an empty workout. */
  onStartFree?: () => void;
  /** When a workout is open, "Training fortsetzen" replaces the start options. */
  hasOpenWorkout?: boolean;
  onContinue?: () => void;
  /** Neutral backup reminder with a button that opens the Backup tab. */
  backupHint?: string | null;
  onOpenBackup?: () => void;
}

export function Home({
  templates,
  exercises,
  onEditTemplates,
  onStart,
  onStartFree,
  hasOpenWorkout = false,
  onContinue,
  backupHint = null,
  onOpenBackup,
}: Props) {
  const nameOf = (id: string) => exercises.find((e) => e.id === id)?.name ?? '';
  const hint =
    backupHint && onOpenBackup ? (
      <div class="panel">
        <p class="stat">{backupHint}</p>
        <button type="button" onClick={onOpenBackup}>
          Daten sichern
        </button>
      </div>
    ) : null;

  if (hasOpenWorkout && onContinue) {
    return (
      <section>
        <h1>Start</h1>
        <Murmelius pose="normal" say={sayingOfDay(new Date())} />
        <div class="actions">
          <button type="button" class="big" onClick={onContinue}>
            Training fortsetzen
          </button>
        </div>
        <div class="actions">
          <button type="button" onClick={onEditTemplates}>
            Vorlagen bearbeiten
          </button>
        </div>
        {hint}
      </section>
    );
  }

  return (
    <section>
      <h1>Start</h1>
      <Murmelius pose="normal" say={sayingOfDay(new Date())} />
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
      {onStartFree && (
        <div class="actions">
          <button type="button" class="big" onClick={onStartFree}>
            Frei starten
          </button>
        </div>
      )}
      <div class="actions">
        <button type="button" onClick={onEditTemplates}>
          Vorlagen bearbeiten
        </button>
      </div>
      {hint}
    </section>
  );
}
