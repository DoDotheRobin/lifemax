import { useEffect, useState } from 'preact/hooks';

interface Props {
  /** Current stored value, already formatted (e.g. "62,5"). */
  value: string;
  /** Parses typed text; null means invalid. */
  parse: (text: string) => number | null;
  /** Called with every valid value as it is typed. */
  onCommit: (n: number) => void;
  /** Neutral hint shown while the typed text is invalid. */
  hint: string;
  /** Text that is still being typed (e.g. "25:"): not saved, but no hint either. */
  incomplete?: (text: string) => boolean;
  id?: string;
  ariaLabel?: string;
  inputMode?: 'decimal' | 'numeric' | 'text';
}

/**
 * Text field for a number that keeps what is being typed (e.g. "62,") while saving each valid value.
 * Invalid text is not saved; a neutral hint is shown instead.
 */
export function DraftField({
  value,
  parse,
  onCommit,
  hint,
  incomplete,
  id,
  ariaLabel,
  inputMode = 'decimal',
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  // Value changed from outside (e.g. a − / + button): show the new value.
  useEffect(() => {
    if (draft !== null && parse(draft) !== parse(value)) setDraft(null);
  }, [value]);

  const invalid =
    draft !== null && draft.trim() !== '' && parse(draft) === null && !(incomplete?.(draft) ?? false);
  const hintId = id ? `${id}-hint` : undefined;

  return (
    <>
      <input
        id={id}
        type="text"
        class="number"
        inputMode={inputMode}
        autoComplete="off"
        aria-label={ariaLabel}
        aria-invalid={invalid}
        aria-describedby={invalid ? hintId : undefined}
        value={draft ?? value}
        onInput={(e) => {
          const text = (e.currentTarget as HTMLInputElement).value;
          setDraft(text);
          const n = parse(text);
          if (n !== null) onCommit(n);
        }}
        onBlur={() => setDraft(null)}
      />
      {invalid && (
        <p class="hint" id={hintId}>
          {hint}
        </p>
      )}
    </>
  );
}
