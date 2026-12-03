# Lifemaxxxxing Gymteil V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine Web App (PWA) fürs iPhone, mit der Robin Kraft-, Körpergewichts- und Lauftrainings in Sekunden einträgt und seinen Fortschritt sieht.

**Architecture:** Statische Single Page App ohne Server. Daten in IndexedDB auf dem Gerät. Reine Logik (Berechnungen, Vorausfüllen, Hinweise) in eigenen Modulen mit Unit Tests, UI als dünne Schicht darüber. Deployment auf GitHub Pages per GitHub Action.

**Tech Stack:** Vite, TypeScript (strict), Preact, `idb`, `vite-plugin-pwa`, Vitest, `fake-indexeddb` (Tests), `@testing-library/preact`. Diagramme als eigenes SVG, keine Diagrammbibliothek.

**Spec:** `claude/2026-12-03-lifemaxxxxing-gymteil-v1-design.md` (im Projekt Lifemaxxxxing). Vor dem Start lesen.

## Hinweis für den Builder

Robin programmiert nicht selbst und hat keinen Mac, nur Windows oder einen anderen Rechner plus iPhone. Erkläre jeden Schritt, den er selbst machen muss (GitHub Konto, Repo anlegen, Pages aktivieren, App zum Homescreen hinzufügen), in einfachen Worten und einzeln. Alles andere erledigst du.

## Global Constraints

- UI Sprache: Deutsch (Schweiz), nie "ß", immer "ss".
- Basisschrift mindestens 20px, Zahlen beim Eintragen mindestens 32px, Touchflächen mindestens 56x56px.
- Hoher Kontrast: Text Kontrast mindestens 7:1 (WCAG AAA). Information nie nur über Farbe (Robin sieht keine Farben). Dunkles und helles Design je nach Systemeinstellung, beide AAA.
- Keine roten Zahlen, keine Streaks, keine Texte mit Schuldton. Hinweise sachlich, z.B. "Seit 3 Wochen gleich".
- Gewicht in kg, Standardschritt 2,5 kg. Dezimalkomma und Dezimalpunkt werden beide akzeptiert, Anzeige mit Komma.
- Tempo in min/km, Format `m:ss /km`.
- Kein Server, kein Login, keine Analytics, keine externen Requests zur Laufzeit.
- Läuft als installierte Homescreen App auf iOS Safari (Vollbild, `display: standalone`, Apple Touch Icon), offline nach erstem Laden.

## Review Focus

1. Eingabe "62,5" mit Komma muss als 62.5 gespeichert werden, nicht als 62 oder NaN. → Test in Task 2 (`parseNumber`).
2. App wird mitten im Training geschlossen (iOS beendet Web Apps oft im Hintergrund): laufendes Training muss beim nächsten Öffnen weitergehen, nicht verloren sein. → Test in Task 1 (Entwurf wird bei jeder Änderung gespeichert).
3. Allererstes Training einer Übung (keine Vorwerte): kein Absturz, sinnvolle Startwerte, kein "letztes Mal" Text. → Test in Task 2.
4. Import einer falschen oder kaputten Datei: verständliche Meldung, bestehende Daten bleiben unverändert. → Test in Task 5.
5. Laufzeit Eingabe in verschiedenen Formen ("25:30", "1:02:15", "25"): korrekt in Sekunden umgerechnet, ungültige Eingabe abgelehnt. → Test in Task 2.

---

## Dateistruktur

```
src/
  model/types.ts         Datentypen
  model/db.ts            IndexedDB Zugriff (einzige Stelle mit idb)
  logic/parse.ts         Zahlen und Zeiten einlesen, formatieren
  logic/progress.ts      Vorwerte, Vorausfüllen, Verlauf, Stagnationshinweis
  logic/backup.ts        Export/Import, Validierung
  ui/App.tsx             Navigation (Start, Training, Fortschritt, Einstellungen)
  ui/Home.tsx            Startbildschirm: Training starten, Vorlagen
  ui/Workout.tsx         Laufendes Training
  ui/SetRow.tsx          Ein Satz mit +/- Knöpfen
  ui/RunEntry.tsx        Lauf eintragen
  ui/Templates.tsx       Vorlagen verwalten
  ui/Progress.tsx        Verlauf pro Übung und Lauf
  ui/LineChart.tsx       SVG Linie mit Punkten und Beschriftung
  ui/Settings.tsx        Backup
  ui/theme.css           Schrift, Kontrast, Grössen
tests/                   spiegelt src/
.github/workflows/deploy.yml
```

## Datentypen (verbindlich für alle Tasks)

```ts
type ExerciseKind = 'weight' | 'bodyweight' | 'run';
interface Exercise { id: string; name: string; kind: ExerciseKind; }
interface Template { id: string; name: string; exerciseIds: string[]; }
interface SetEntry { reps: number; weightKg: number | null; } // null bei bodyweight
interface ExerciseLog { exerciseId: string; sets: SetEntry[]; }
interface RunLog { exerciseId: string; distanceKm: number; durationSec: number; }
interface Workout {
  id: string; startedAt: string; finishedAt: string | null; // ISO
  templateId: string | null; exercises: ExerciseLog[]; runs: RunLog[];
}
interface Meta { lastBackupAt: string | null; }
```

---

### Task 1: Projektgerüst, Speicher, Entwurf überlebt Neustart

**Files:**
- Create: Projekt via Vite (preact-ts), `vite.config.ts` mit `vite-plugin-pwa` (Manifest: name "Lifemaxxxxing", short_name "Lifemax", display standalone, Icons 192/512 und apple-touch-icon 180, `base` auf Repo Namen), `src/model/types.ts`, `src/model/db.ts`, `src/ui/theme.css`
- Test: `tests/model/db.test.ts`

**Interfaces:**
- Produces in `db.ts`:
  - `saveExercise(e: Exercise): Promise<void>`, `listExercises(): Promise<Exercise[]>`, `deleteExercise(id: string): Promise<void>`
  - `saveTemplate(t: Template): Promise<void>`, `listTemplates(): Promise<Template[]>`, `deleteTemplate(id: string): Promise<void>`
  - `saveWorkout(w: Workout): Promise<void>`, `listWorkouts(): Promise<Workout[]>` (neueste zuerst), `getOpenWorkout(): Promise<Workout | null>` (finishedAt === null)
  - `getMeta(): Promise<Meta>`, `setMeta(m: Meta): Promise<void>`
  - `replaceAll(data: { exercises: Exercise[]; templates: Template[]; workouts: Workout[]; meta: Meta }): Promise<void>` (in einer Transaktion)

- [ ] **Step 1: Tests schreiben** (`fake-indexeddb/auto` importieren)
  - `saves and lists exercises`
  - `listWorkouts returns newest first`
  - `getOpenWorkout returns the unfinished workout after reopening the db` (DB schliessen, neu öffnen, Workout mit `finishedAt: null` ist da)
  - `replaceAll is atomic`: wenn ein Datensatz ungültig ist (z.B. fehlende id), sind danach die alten Daten unverändert
- [ ] **Step 2:** `npx vitest run tests/model` → FAIL
- [ ] **Step 3:** `db.ts` implementieren, Stores `exercises`, `templates`, `workouts` (Index auf `startedAt`), `meta`
- [ ] **Step 4:** `npx vitest run tests/model` → PASS; `npm run build` → ohne Fehler
- [ ] **Step 5:** Commit `feat: project scaffold, PWA manifest, storage`

### Task 2: Logik für Eingabe, Vorwerte und Fortschritt

**Files:**
- Create: `src/logic/parse.ts`, `src/logic/progress.ts`
- Test: `tests/logic/parse.test.ts`, `tests/logic/progress.test.ts`

**Interfaces:**
- Produces in `parse.ts`:
  - `parseNumber(input: string): number | null` ("62,5" → 62.5, "62.5" → 62.5, "" / "abc" / negativ → null)
  - `formatKg(kg: number): string` (62.5 → "62,5 kg", 60 → "60 kg")
  - `parseDuration(input: string): number | null` ("25" → 1500, "25:30" → 1530, "1:02:15" → 3735, "25:75" → null)
  - `formatDuration(sec: number): string` (1530 → "25:30", 3735 → "1:02:15")
  - `pacePerKm(distanceKm: number, durationSec: number): string` (5, 1500 → "5:00 /km"; Distanz 0 → "–")
- Produces in `progress.ts`:
  - `lastSetsFor(exerciseId: string, workouts: Workout[]): SetEntry[] | null` (aus dem letzten abgeschlossenen Training mit dieser Übung)
  - `prefillSets(kind: ExerciseKind, last: SetEntry[] | null): SetEntry[]` (mit Vorwerten: Kopie davon; ohne: 3 Sätze à 10 Wdh, Gewicht 20 bei weight, null bei bodyweight)
  - `weightSeries(exerciseId: string, workouts: Workout[]): { date: string; value: number }[]` (pro Training das schwerste Gewicht; bei bodyweight die meisten Wdh in einem Satz)
  - `runSeries(exerciseId: string, workouts: Workout[]): { date: string; distanceKm: number; durationSec: number; paceSecPerKm: number }[]`
  - `stagnationHint(series: { date: string; value: number }[], today: Date): string | null` → "Seit N Wochen gleich" wenn die letzten Werte über mindestens 3 Wochen und mindestens 3 Trainings nicht gestiegen sind, sonst null. Bei Steigerung im letzten Training: "Neuer Bestwert" wenn es der höchste Wert überhaupt ist.

- [ ] **Step 1: Tests schreiben** mit genau den Werten oben, plus:
  - `lastSetsFor returns null for an exercise never done` und `prefillSets('weight', null)` → `[{reps:10,weightKg:20}×3]`
  - `lastSetsFor ignores the open (unfinished) workout`
  - `stagnationHint returns null with fewer than 3 workouts`
  - `stagnationHint` Text enthält keine Wörter "nur", "leider", "versagt" (Test über Regex)
- [ ] **Step 2:** `npx vitest run tests/logic` → FAIL
- [ ] **Step 3:** Implementieren
- [ ] **Step 4:** `npx vitest run tests/logic` → PASS
- [ ] **Step 5:** Commit `feat: parsing, prefill and progress logic`

### Task 3: Vorlagen und Übungen verwalten

**Files:**
- Create: `src/ui/App.tsx`, `src/ui/Home.tsx`, `src/ui/Templates.tsx`
- Test: `tests/ui/templates.test.tsx`

**Interfaces:**
- Consumes: `db.ts` (Task 1)
- Produces: `App` mit Navigation unten (4 grosse Knöpfe mit Text, nicht nur Icons: "Start", "Training", "Fortschritt", "Backup")

Erster Start: drei Beispielvorlagen anlegen ("Oberkörper": Bankdrücken, Klimmzüge, Schulterdrücken; "Unterkörper": Kniebeuge, Kreuzheben, Ausfallschritte; "Lauf": Lauf 5 km), damit Robin sofort loslegen kann. Alle frei änderbar.

- [ ] **Step 1: Tests schreiben**
  - `creates a template with two exercises and shows it on Home`
  - `deleting a template keeps past workouts that used it`
  - `seeds three example templates only on first start`
- [ ] **Step 2:** Tests → FAIL
- [ ] **Step 3:** Implementieren. Neue Übung: Name plus Art (Gewicht / Körpergewicht / Lauf) als drei grosse Knöpfe mit Text.
- [ ] **Step 4:** Tests → PASS
- [ ] **Step 5:** Commit `feat: templates and exercises`

### Task 4: Training eintragen

**Files:**
- Create: `src/ui/Workout.tsx`, `src/ui/SetRow.tsx`, `src/ui/RunEntry.tsx`
- Test: `tests/ui/workout.test.tsx`

**Interfaces:**
- Consumes: `db.ts`, `parse.ts`, `progress.ts` (`lastSetsFor`, `prefillSets`, `pacePerKm`)

Verhalten:
- Start über Vorlage oder "Frei starten". Gibt es ein offenes Training, zeigt Home stattdessen "Training fortsetzen".
- Pro Übung: Zeile "Letztes Mal: 3 × 10 × 60 kg" (fehlt beim ersten Mal). Sätze vorausgefüllt. Jeder Satz: Wdh und Gewicht mit grossen − / + Knöpfen (Gewicht ±2,5) und direkt antippbar zum Tippen; ein Knopf "✓ erledigt" pro Satz. "+ Satz" und "+ Übung".
- Lauf: Distanz (km) und Zeit eingeben, Tempo erscheint sofort.
- Jede Änderung wird sofort gespeichert (`saveWorkout`).
- "Training beenden" setzt `finishedAt` und zeigt kurz, welche Übungen gesteigert wurden (z.B. "Bankdrücken: 60 → 62,5 kg"), dann zurück zu Start.

- [ ] **Step 1: Tests schreiben**
  - `prefills sets from the last finished workout`
  - `plus button adds 2.5 kg`
  - `typed "62,5" is stored as 62.5`
  - `every change is saved; reloading shows "Training fortsetzen" with the same sets`
  - `run entry shows pace "5:00 /km" for 5 km in 25:00`
  - `finish screen lists exercises with higher top weight than last time`
- [ ] **Step 2:** Tests → FAIL
- [ ] **Step 3:** Implementieren
- [ ] **Step 4:** Tests → PASS
- [ ] **Step 5:** Commit `feat: workout logging`

### Task 5: Fortschritt und Backup

**Files:**
- Create: `src/ui/Progress.tsx`, `src/ui/LineChart.tsx`, `src/ui/Settings.tsx`, `src/logic/backup.ts`
- Test: `tests/logic/backup.test.ts`, `tests/ui/progress.test.tsx`

**Interfaces:**
- Consumes: `progress.ts` (`weightSeries`, `runSeries`, `stagnationHint`), `db.ts` (`replaceAll`, `getMeta`, `setMeta`)
- Produces in `backup.ts`:
  - `exportData(): Promise<string>` (JSON mit `version: 1`, allen Stores; setzt `lastBackupAt`)
  - `parseBackup(json: string): { ok: true; data: ... } | { ok: false; message: string }`
  - `backupDue(meta: Meta, today: Date): boolean` (null oder älter als 30 Tage)

Verhalten:
- Fortschritt: Liste der Übungen, Tippen öffnet Verlauf. `LineChart`: dicke Linie (mind. 4px), grosse Punkte, letzter Wert und Bestwert als Text daneben. Darüber der Hinweis aus `stagnationHint`, falls vorhanden. Bei Läufen Verlauf der Zeit, plus Tempo als Text.
- Backup: "Daten sichern" lädt Datei `lifemax-backup-JJJJ-MM-TT.json` über das iOS Teilen Menü (Web Share API mit Datei, Fallback Download). "Daten laden" mit Bestätigung, ersetzt alles.
- Wenn `backupDue`: sachlicher Hinweis auf Start "Letztes Backup vor über 30 Tagen", mit Knopf.

- [ ] **Step 1: Tests schreiben**
  - `export then parseBackup round-trips all data`
  - `parseBackup rejects non-JSON with message "Diese Datei ist kein Lifemax Backup."`
  - `parseBackup rejects wrong version or missing fields`; nach fehlgeschlagenem Import sind alte Daten unverändert
  - `backupDue is true when lastBackupAt is null or 31 days ago, false at 29 days`
  - `progress view shows best value as text, not only as chart`
- [ ] **Step 2:** Tests → FAIL
- [ ] **Step 3:** Implementieren
- [ ] **Step 4:** Tests → PASS
- [ ] **Step 5:** Commit `feat: progress charts and backup`

### Task 6: Veröffentlichen und aufs iPhone bringen

**Files:**
- Create: `.github/workflows/deploy.yml` (Build mit `npm ci && npm test && npm run build`, Deploy auf GitHub Pages), `ANLEITUNG.md` (Schritte für Robin)

- [ ] **Step 1:** Lighthouse oder axe Check lokal: keine Kontrastfehler, PWA installierbar
- [ ] **Step 2:** Robin durch diese Schritte führen, einzeln, auf Antwort warten: GitHub Konto anlegen, Repo `lifemax` erstellen, Code pushen, unter Settings → Pages "GitHub Actions" wählen
- [ ] **Step 3:** Action läuft grün; URL `https://<user>.github.io/lifemax/` öffnet die App
- [ ] **Step 4:** Robin auf dem iPhone: Link in Safari öffnen → Teilen → "Zum Home Bildschirm". App startet im Vollbild, funktioniert im Flugmodus.
- [ ] **Step 5:** In `ANLEITUNG.md` beschreiben, wie Robin in der iPhone App "Erinnerungen" drei wiederkehrende Erinnerungen (morgens, abends, sonntags) mit dem App Link als URL anlegt.
- [ ] **Step 6:** Commit `chore: deploy to GitHub Pages`
