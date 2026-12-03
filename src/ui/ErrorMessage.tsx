import { useState } from 'preact/hooks';

export const LOAD_ERROR = 'Daten konnten nicht geladen werden.';
export const SAVE_ERROR = 'Speichern hat nicht geklappt. Bitte nochmals versuchen.';

export function ErrorMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" class="error-note">
      {message}
    </p>
  );
}

/** Runs an async action; on failure shows a neutral message instead of failing silently. */
export function useGuard() {
  const [error, setError] = useState<string | null>(null);
  async function guard(fn: () => Promise<void>): Promise<void> {
    setError(null);
    try {
      await fn();
    } catch {
      setError(SAVE_ERROR);
    }
  }
  return { error, guard };
}
