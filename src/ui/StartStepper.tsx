import { formatDecimal, parseNumber } from '../logic/parse';
import { DraftField } from './DraftField';

interface Props {
  id: string;
  /** Short visible label above the row (e.g. "Wdh"). */
  unit: string;
  /** Full German name for screen readers (e.g. "Wiederholungen"). */
  accessibleName: string;
  /** Name used in the button labels; defaults to accessibleName. */
  buttonName?: string;
  /** Unit appended to the step in the button labels, e.g. " kg". */
  stepUnit?: string;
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
export function StartStepper({ id, unit, accessibleName, buttonName, stepUnit = '', value, min, step, integer, stepLabel, hint, onChange }: Props) {
  const parse = (text: string) => {
    const n = parseNumber(text);
    if (n === null || n < min) return null;
    return integer && !Number.isInteger(n) ? null : n;
  };
  const bName = buttonName ?? accessibleName;
  return (
    <div class="stepper-group">
      <span class="unit" aria-hidden="true">
        {unit}
      </span>
      <div class="stepper">
        <button
          type="button"
          class="step-btn"
          aria-label={`${bName} minus ${stepLabel}${stepUnit}`}
          onClick={() => onChange(Math.max(min, round(value - step)))}
        >
          −
        </button>
        <DraftField
          id={id}
          ariaLabel={accessibleName}
          value={formatDecimal(value)}
          parse={parse}
          onCommit={(n) => onChange(round(n))}
          hint={hint}
          inputMode={integer ? 'numeric' : 'decimal'}
        />
        <button
          type="button"
          class="step-btn"
          aria-label={`${bName} plus ${stepLabel}${stepUnit}`}
          onClick={() => onChange(round(value + step))}
        >
          +
        </button>
      </div>
    </div>
  );
}
