import { useEffect, useRef, useState } from 'preact/hooks';
import { exportData, parseBackup, type BackupData } from '../logic/backup';
import { getMeta, replaceAll, setMeta } from '../model/db';
import type { Meta } from '../model/types';
import { ErrorMessage, LOAD_ERROR, useGuard } from './ErrorMessage';

const pad2 = (n: number) => String(n).padStart(2, '0');

/** lifemax-backup-JJJJ-MM-TT.json with the local date. */
export function backupFileName(d: Date): string {
  return `lifemax-backup-${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}.json`;
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface Props {
  /** Called after a successful import so the app reloads all its data. */
  onImported: () => void;
  notice?: string | null;
}

export function Settings({ onImported, notice = null }: Props) {
  const [meta, setMetaState] = useState<Meta | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [status, setStatus] = useState<string | null>(notice);
  const [importError, setImportError] = useState<string | null>(null);
  const [pending, setPending] = useState<BackupData | null>(null);
  const [retryFile, setRetryFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const replacing = useRef(false);
  const retrying = useRef(false);
  const { error, guard } = useGuard();

  useEffect(() => {
    getMeta()
      .then(setMetaState)
      .catch(() => setLoadError(true));
  }, []);

  async function restore(previous: Meta) {
    try {
      await setMeta(previous);
    } catch {
      // keep the original outcome; a failed restore must not mask it
    }
  }

  async function save() {
    setStatus(null);
    setRetryFile(null);
    await guard(async () => {
      const previous = await getMeta();
      const json = await exportData();
      const file = new File([json], backupFileName(new Date()), { type: 'application/json' });
      const canShare = typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] });
      if (canShare) {
        try {
          await navigator.share({ files: [file] });
        } catch (err) {
          // Nothing delivered: keep the old date, so lastBackupAt is never advanced falsely.
          await restore(previous);
          if (err instanceof Error && err.name === 'AbortError') return;
          // Other failure (e.g. the user activation expired): offer a fresh tap to share again.
          setRetryFile(file);
          return;
        }
      } else {
        download(file);
      }
      setMetaState(await getMeta());
      setStatus('Backup gespeichert');
    });
  }

  function retryShare() {
    if (!retryFile || retrying.current) return;
    const file = retryFile;
    // share() must be the first action so the tap's user activation is still fresh.
    let shared: Promise<void>;
    try {
      shared = navigator.share({ files: [file] });
    } catch (err) {
      shared = Promise.reject(err);
    }
    retrying.current = true;
    void guard(async () => {
      try {
        try {
          await shared;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') return; // button stays
          download(file);
        }
        await setMeta({ lastBackupAt: new Date().toISOString() });
        setMetaState(await getMeta());
        setRetryFile(null);
        setStatus('Backup gespeichert');
      } finally {
        retrying.current = false;
      }
    });
  }

  async function chosen(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    setStatus(null);
    setImportError(null);
    setPending(null);
    if (!file) return;
    await guard(async () => {
      const result = parseBackup(await readFile(file));
      if (result.ok) setPending(result.data);
      else setImportError(result.message);
    });
  }

  async function replace() {
    if (!pending || replacing.current) return;
    const data = pending;
    replacing.current = true;
    await guard(async () => {
      await replaceAll(data);
      setPending(null);
      onImported();
    });
    replacing.current = false;
  }

  if (loadError) return <ErrorMessage message={LOAD_ERROR} />;

  return (
    <section>
      <h1>Backup</h1>
      <ErrorMessage message={error} />
      <ErrorMessage message={importError} />
      {status && (
        <p role="status" class="stat">
          {status}
        </p>
      )}
      {retryFile && (
        <div class="panel">
          <p class="stat">Das Teilen hat nicht geklappt. Bitte nochmals tippen.</p>
          <button type="button" class="big" onClick={retryShare}>
            Backup-Datei teilen
          </button>
        </div>
      )}
      <p class="note">
        {meta?.lastBackupAt ? `Letztes Backup: ${formatDay(meta.lastBackupAt)}` : 'Noch kein Backup gespeichert'}
      </p>
      <div class="actions">
        <button type="button" class="big" onClick={save}>
          Daten sichern
        </button>
        <button type="button" class="big" onClick={() => fileInput.current?.click()}>
          Daten laden
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          aria-label="Backup Datei"
          hidden
          onChange={chosen}
        />
      </div>
      {pending && (
        <div class="panel" role="group" aria-label="Daten ersetzen">
          <p class="stat">Alle Daten auf diesem Gerät werden durch das Backup ersetzt.</p>
          <button type="button" class="primary" onClick={replace}>
            Ersetzen
          </button>
          <button type="button" onClick={() => setPending(null)}>
            Abbrechen
          </button>
        </div>
      )}
    </section>
  );
}
