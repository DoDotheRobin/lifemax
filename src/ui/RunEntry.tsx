import { formatDecimal, formatDuration, pacePerKm, parseDuration, parseNumber } from '../logic/parse';
import type { RunLog } from '../model/types';
import { DraftField } from './DraftField';

interface Props {
  run: RunLog;
  /** Unique per workout; used for input ids. */
  idPrefix: string;
  onChange: (run: RunLog) => void;
}

// Empty field means "not entered yet" (stored as 0, R14).
const parseDistance = (t: string) => (t.trim() === '' ? 0 : parseNumber(t));
const parseTime = (t: string) => (t.trim() === '' ? 0 : parseDuration(t));
/** "25:" or "1:02:" while typing: wait for the next digits. */
const timeIncomplete = (t: string) => /^\d+(:\d+)?:$/.test(t.trim());

/** Distance and time of a run; pace appears as soon as both are entered. */
export function RunEntry({ run, idPrefix, onChange }: Props) {
  const pace = run.distanceKm > 0 && run.durationSec > 0 ? pacePerKm(run.distanceKm, run.durationSec) : '–';
  return (
    <div class="run">
      <div class="field">
        <label for={`${idPrefix}-km`}>Distanz in km</label>
        <DraftField
          id={`${idPrefix}-km`}
          value={run.distanceKm > 0 ? formatDecimal(run.distanceKm) : ''}
          parse={parseDistance}
          onCommit={(distanceKm) => onChange({ ...run, distanceKm })}
          hint="Bitte eine Zahl eingeben, z.B. 5,2"
        />
      </div>
      <div class="field">
        <label for={`${idPrefix}-time`}>Zeit (mm:ss)</label>
        <DraftField
          id={`${idPrefix}-time`}
          value={run.durationSec > 0 ? formatDuration(run.durationSec) : ''}
          parse={parseTime}
          onCommit={(durationSec) => onChange({ ...run, durationSec })}
          hint="Bitte Zeit eingeben, z.B. 25:00"
          incomplete={timeIncomplete}
          inputMode="text"
        />
      </div>
      <p class="pace" aria-live="polite">
        {`Tempo: ${pace}`}
      </p>
    </div>
  );
}
