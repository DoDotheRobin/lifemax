import { formatDecimal, parseNumber } from '../logic/parse';
import type { SetEntry } from '../model/types';
import { DraftField } from './DraftField';

export const WEIGHT_STEP = 2.5;

interface Props {
  /** Unique per workout; used for input and hint ids. */
  idPrefix: string;
  /** 0-based position; shown as "Satz 1", "Satz 2", … */
  index: number;
  set: SetEntry;
  bodyweight: boolean;
  onChange: (set: SetEntry) => void;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

function parseReps(text: string): number | null {
  const n = parseNumber(text);
  return n !== null && Number.isInteger(n) ? n : null;
}

/** One set: reps and weight with large − / + buttons, directly editable, plus "erledigt". */
export function SetRow({ idPrefix, index, set, bodyweight, onChange }: Props) {
  const n = index + 1;
  const change = (patch: Partial<SetEntry>) => onChange({ ...set, ...patch });
  const weight = set.weightKg ?? 0;

  return (
    <li class="set">
      <span class="set-title">Satz {n}</span>

      <div class="stepper-group">
        <span class="unit" aria-hidden="true">
          Wdh
        </span>
        <div class="stepper">
          <button
            type="button"
            class="step-btn"
            aria-label={`Wiederholungen minus 1, Satz ${n}`}
            onClick={() => change({ reps: Math.max(0, set.reps - 1) })}
          >
            −
          </button>
          <DraftField
            id={`${idPrefix}-reps`}
            ariaLabel={`Wiederholungen, Satz ${n}`}
            value={String(set.reps)}
            parse={parseReps}
            onCommit={(reps) => change({ reps })}
            hint="Bitte eine ganze Zahl eingeben"
            inputMode="numeric"
          />
          <button
            type="button"
            class="step-btn"
            aria-label={`Wiederholungen plus 1, Satz ${n}`}
            onClick={() => change({ reps: set.reps + 1 })}
          >
            +
          </button>
        </div>
      </div>

      {!bodyweight && (
        <div class="stepper-group">
          <span class="unit" aria-hidden="true">
            kg
          </span>
          <div class="stepper">
            <button
              type="button"
              class="step-btn"
              aria-label={`Gewicht minus 2,5 kg, Satz ${n}`}
              onClick={() => change({ weightKg: Math.max(0, round(weight - WEIGHT_STEP)) })}
            >
              −
            </button>
            <DraftField
              id={`${idPrefix}-kg`}
              ariaLabel={`Gewicht in kg, Satz ${n}`}
              value={formatDecimal(weight)}
              parse={parseNumber}
              onCommit={(kg) => change({ weightKg: round(kg) })}
              hint="Bitte eine Zahl eingeben, z.B. 62,5"
            />
            <button
              type="button"
              class="step-btn"
              aria-label={`Gewicht plus 2,5 kg, Satz ${n}`}
              onClick={() => change({ weightKg: round(weight + WEIGHT_STEP) })}
            >
              +
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        class="done-btn"
        aria-label={`Satz ${n} erledigt`}
        aria-pressed={set.done === true}
        onClick={() => change({ done: !set.done })}
      >
        {set.done ? '✓ erledigt' : '○ erledigt'}
      </button>
    </li>
  );
}
