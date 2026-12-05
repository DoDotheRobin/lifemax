import { formatDecimal, parseNumber } from '../logic/parse';
import { DraftField } from './DraftField';

interface Props {
  id: string;
  /** Visible unit above the row, also the field's accessible name (e.g. "Sätze"). */
  unit: string;
  value: number;
  min: number;
  step: number;
  integer: boolean;
  /** Text used in the button labels, e.g. "1" or "2,5". */
  stepLabel: string;
  hint: string;
  onChange: (n: number) => void;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Number field with large − / + buttons; same markup and classes as in SetRow. */
export function StartStepper({ id, unit, value, min, step, integer, stepLabel, hint, onChange }: Props) {
  const parse = (text: string) => {
    const n = parseNumber(text);
    if (n === null || n < min) return null;
    return integer && !Number.isInteger(n) ? null : n;
  };
  return (
    <div class="stepper-group">
      <span class="unit" aria-hidden="true">
        {unit}
      </span>
      <div class="stepper">
        <button
          type="button"
          class="step-btn"
          aria-label={`${unit} minus ${stepLabel}`}
          onClick={() => onChange(Math.max(min, round(value - step)))}
        >
          −
        </button>
        <DraftField
          id={id}
          ariaLabel={unit}
          value={formatDecimal(value)}
          parse={parse}
          onCommit={(n) => onChange(round(n))}
          hint={hint}
          inputMode={integer ? 'numeric' : 'decimal'}
        />
        <button
          type="button"
          class="step-btn"
          aria-label={`${unit} plus ${stepLabel}`}
          onClick={() => onChange(round(value + step))}
        >
          +
        </button>
      </div>
    </div>
  );
}
