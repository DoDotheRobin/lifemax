/** iOS Safari exposes navigator.standalone (true for a Home Screen web app). */
interface IosNavigator extends Navigator {
  standalone?: boolean;
}

/**
 * True when the app runs in a normal browser tab instead of the installed Home Screen app.
 * On iOS the two have separate storage, so workouts logged in Safari never reach the app.
 */
export function isBrowserMode(): boolean {
  const iosStandalone = (navigator as IosNavigator).standalone === true;
  const displayStandalone =
    typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  return !(iosStandalone || displayStandalone);
}

/** Persistent neutral notice at the top of Start and Training in browser mode. */
export function BrowserNotice() {
  return (
    <div class="panel browser-note" role="note">
      <p class="stat">
        Du bist im Browser. Deine Trainings sind in der Lifemax App auf dem Home-Bildschirm. Bitte öffne sie dort.
      </p>
    </div>
  );
}

interface ConfirmProps {
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asked before a new workout is started in browser mode. */
export function BrowserStartConfirm({ onConfirm, onCancel }: ConfirmProps) {
  return (
    <div class="panel" role="group" aria-label="Training im Browser starten">
      <p class="finish-check">Ein Training hier im Browser erscheint nicht in der App auf dem Home-Bildschirm.</p>
      <div class="actions">
        <button type="button" class="big" onClick={onConfirm}>
          Trotzdem hier im Browser eintragen
        </button>
        <button type="button" class="big primary" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </div>
  );
}
