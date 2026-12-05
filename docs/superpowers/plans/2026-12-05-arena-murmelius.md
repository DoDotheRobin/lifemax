# Arena, Murmelius, Startwerte und Wdh-Fortschritt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die bestehende Lifemax PWA bekommt die Farbwelt "Arena", das Maskottchen Murmelius Maximus, Startwerte beim Anlegen einer Übung und Wiederholungs-Grafiken im Fortschritt.

**Architecture:** Reine Logik (Serien, Vergleichsregel, Vorausfüllen) in `src/logic/progress.ts` mit Unit Tests; UI-Schicht in `src/ui/`. Farben als CSS-Variablen in `theme.css`, ein Test liest die Datei und prüft Kontraste. Murmelius ist ein eigenes Bauteil, das PNGs aus `public/maskottchen/` lädt und bei Fehlen ein SVG zeigt.

**Tech Stack:** Vite, TypeScript strict, Preact, idb, vite-plugin-pwa, Vitest, @testing-library/preact, fake-indexeddb (alles vorhanden, keine neuen Abhängigkeiten).

**Spec:** `docs/superpowers/specs/2026-12-05-arena-murmelius-design.md` (ergänzt `claude/2026-12-03-lifemaxxxxing-gymteil-v1-design.md`).

## Global Constraints

- UI Sprache Deutsch (Schweiz), nie "ß", immer "ss".
- Basisschrift mindestens 20px, Zahlen beim Eintragen mindestens 32px, Touchflächen mindestens 56x56px. Nichts wird kleiner als heute.
- Text-Kontrast mindestens 7:1 in hell und dunkel. Information nie nur über Farbe.
- Keine roten Zahlen, keine Streaks, keine Texte mit Schuldton; Murmelius tadelt und drängelt nie.
- Kein Server, keine externen Requests zur Laufzeit; offline nach erstem Laden (Maskottchen-PNGs werden vorgecacht; `globPatterns` enthält bereits png).
- Animationen nur CSS, unter 0,6 s, nie `infinite`; bei `prefers-reduced-motion: reduce` keine Animation.
- Alte Daten und alte Backups ohne `Exercise.start` bleiben gültig.
- Shell: Windows PowerShell 5.1 oder Git Bash; jedes PowerShell-Kommando beginnt mit `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User'); Set-Location C:\Users\anwender\lifemax;`. Branch `arena-murmelius`, nie pushen, nie Branch wechseln.
- Commits enden mit `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Übung mit Gewicht, alle Sätze 0 kg (z.B. Startwert 0 kg): Serien und Score dürfen nicht NaN/-Infinity liefern; Gewicht 0 zählt normal. → Test in Task 1.
2. Altes Backup ohne `start`, und Backup mit kaputtem `start` (`{sets: "3"}`): ersteres gültig, letzteres abgelehnt. → Test in Task 1.
3. Startwerte-Formular: Sätze 0 oder negative Werte per Minus-Knopf; Untergrenze Sätze 1, Wdh 0, kg 0. → Test in Task 2.
4. Ein einziges Training im Fortschritt: alle Grafiken zeigen einen Punkt, kein Hinweis. → Test in Task 3.
5. Maskottchen-PNG fehlt (Normalfall bis Robin liefert): Platzhalter erscheint, kein kaputtes Bild-Symbol. → Test in Task 5.

---

### Task 1: Logik — Startwerte, Kraft-Serie, Vergleichsregel, Backup

**Files:**
- Modify: `src/model/types.ts`, `src/logic/progress.ts`, `src/logic/backup.ts`
- Test: `tests/logic/progress.test.ts`, `tests/logic/backup.test.ts`

**Interfaces:**
- Produces:
  - `interface StartValues { sets: number; reps: number; weightKg: number | null }`; `Exercise.start?: StartValues`.
  - `prefillSets(kind: ExerciseKind, last: SetEntry[] | null, start?: StartValues): SetEntry[]` — Vorrang: `last`, dann `start` (`start.sets` Sätze mit `reps`, `weightKg`; bei kind `bodyweight` immer `weightKg: null`), sonst wie heute.
  - `interface StrengthPoint { date: string; topKg: number | null; repsAtTop: number; totalKg: number; totalReps: number; score: number }`
  - `strengthSeries(exerciseId: string, workouts: Workout[]): StrengthPoint[]` — nur beendete Trainings, älteste zuerst, eins pro Training mit ≥1 Satz. `topKg` = max weightKg der Sätze mit weightKg !== null, sonst null. `repsAtTop` = max reps unter Sätzen mit `weightKg === topKg` (bei null: max reps aller Sätze). `totalKg` = Σ reps × (weightKg ?? 0). `totalReps` = Σ reps. `score` = `topKg === null ? repsAtTop : topKg * 1000 + Math.min(repsAtTop, 999)`.
  - `isStronger(now: SetEntry[], before: SetEntry[]): boolean` — gleiche Regel: höheres Top-Gewicht, oder gleiches Top-Gewicht und mehr Wdh dabei; ohne Gewicht: mehr max Wdh. (Intern auf dieselbe Score-Berechnung stützen.)
  - `stagnationHint` bleibt unverändert (bekommt künftig `{date, value: score}`).

- [ ] **Step 1: Failing tests** in `tests/logic/progress.test.ts`:
  - `prefillSets('weight', null, {sets: 4, reps: 8, weightKg: 40})` → 4 × `{reps: 8, weightKg: 40}`; mit `last` gegeben → `last` gewinnt; `prefillSets('bodyweight', null, {sets: 2, reps: 15, weightKg: 40})` → 2 × `{reps: 15, weightKg: null}`.
  - `strengthSeries`: Training mit Sätzen `[{8,60},{6,60},{10,50}]` → `topKg 60, repsAtTop 8, totalKg 1340, totalReps 24, score 60008`; Körpergewicht `[{12,null},{10,null}]` → `topKg null, repsAtTop 12, totalReps 22, totalKg 0, score 12`; unbeendetes Training ignoriert; Sätze alle 0 kg `[{10,0}]` → `topKg 0, repsAtTop 10, score 10`, keine NaN.
  - `isStronger`: 60×8 vs 60×6 → true; 62,5×5 vs 60×8 → true; 60×6 vs 60×8 → false; 57,5×12 vs 60×6 → false.
  - `stagnationHint(strengthSeries(...).map(p => ({date: p.date, value: p.score})), today)` gibt "Neuer Bestwert", wenn nur die Wdh beim gleichen Gewicht steigen (3 Trainings 60×6, 60×6, 60×8).
- [ ] **Step 2:** `npx vitest run tests/logic/progress.test.ts` → FAIL (Funktionen fehlen).
- [ ] **Step 3: Failing tests** in `tests/logic/backup.test.ts`: Backup mit Übung ohne `start` → ok; mit `start: {sets: 3, reps: 10, weightKg: 20}` → ok und Feld bleibt erhalten; mit `start: {sets: 3, reps: 10, weightKg: null}` → ok; mit `start: {sets: '3', reps: 10, weightKg: 20}` → nicht ok.
- [ ] **Step 4:** Implementieren (Typen, Funktionen; in `backup.ts` erweitert `isExercise` um: `start` fehlt oder ist Record mit `isNum(sets) && sets >= 1 && Number.isInteger(sets)`, `isNum(reps) && reps >= 0`, `weightKg` Zahl ≥ 0 oder null).
- [ ] **Step 5:** `npx vitest run` → alle Tests PASS (auch die bestehenden).
- [ ] **Step 6:** Commit `feat: Startwerte, Kraft-Serie und Vergleichsregel`.

### Task 2: Startwerte im Formular, Vorausfüllen und Trainingsende

**Files:**
- Modify: `src/ui/NewExerciseForm.tsx`, `src/ui/Workout.tsx`
- Test: `tests/ui/templates.test.tsx` (Formular wird dort schon getestet), `tests/ui/workout.test.tsx`

**Interfaces:**
- Consumes: `StartValues`, `prefillSets(kind, last, start)`, `isStronger(now, before)` aus Task 1.
- Produces: `increases(done, history, exercises): string[]` liefert zusätzlich bei gleichem Top-Gewicht und mehr Wdh die Zeile `"Bankdrücken: 60 kg, 6 → 8 Wdh"`; bestehende Zeilenformate bleiben. Export `hasNewBest(done: Workout, history: Workout[]): boolean` = irgendeine Übung `isStronger` gegenüber `lastSetsFor` (für Task 5).

- [ ] **Step 1: Failing tests:**
  - Formular: Art "Gewicht" zeigt Felder "Sätze" (3), "Wdh" (10), "kg" (20) mit − / + Knöpfen (≥56px über bestehende Klassen `.stepper`, `.step-btn`); Art "Körpergewicht" zeigt Sätze und Wdh, kein kg; Art "Lauf" keine Startwerte. Anlegen ruft `onCreate` mit `start: {sets, reps, weightKg}` (bei Körpergewicht `weightKg: null`, bei Lauf kein `start`). Minus bei Sätze 1 bleibt 1, Wdh 0 bleibt 0, kg 0 bleibt 0.
  - Workout: Übung mit `start {sets: 4, reps: 8, weightKg: 40}` ohne Historie wird mit 4 Sätzen 8 × 40 kg vorausgefüllt.
  - `increases`: 60×6 vorher, 60×8 jetzt → `["Bankdrücken: 60 kg, 6 → 8 Wdh"]`; `hasNewBest` true; 60×8 vs 60×8 → `[]`, false.
- [ ] **Step 2:** `npx vitest run tests/ui` → FAIL.
- [ ] **Step 3:** Implementieren. Die Startwerte-Stepper verwenden dieselbe Markup-Struktur wie `SetRow` (Einheit über der Zeile, `DraftField`); `withExercise` und die "Satz hinzufügen"-Stelle (Workout.tsx ~Zeile 279) reichen `ex.start` an `prefillSets` weiter.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat: Startwerte beim Anlegen einer Übung`.

### Task 3: Fortschritt mit Wiederholungs- und Gesamt-Grafiken

**Files:**
- Modify: `src/ui/Progress.tsx`
- Test: `tests/ui/progress.test.tsx`

**Interfaces:**
- Consumes: `strengthSeries`, `stagnationHint` (Task 1), `LineChart` (unverändert, `title` unterscheidet die Grafiken für Screenreader).

- [ ] **Step 1: Failing tests:**
  - Übung mit Gewicht, 3 Trainings 60×6, 60×6, 60×8: drei Überschriften (h2) "Gewicht", "Wiederholungen beim schwersten Gewicht", "Gesamt gestemmt"; drei Grafiken (role img); Hinweis "Neuer Bestwert".
  - Körpergewicht: zwei Überschriften "Wiederholungen", "Wiederholungen insgesamt".
  - Ein einziges Training: Grafiken vorhanden, kein Hinweistext.
  - Gesamt gestemmt formatiert mit `formatKg` (z.B. "1340 kg").
- [ ] **Step 2:** `npx vitest run tests/ui/progress.test.tsx` → FAIL.
- [ ] **Step 3:** Implementieren: Detail für weight/bodyweight nutzt `strengthSeries`; `hint = stagnationHint(points.map(p => ({date: p.date, value: p.score})), new Date())`; "Bestwert"/"Letzter Wert" bleiben über der ersten Grafik, bei Gewicht als `"60 kg × 8"` (Top-Gewicht × repsAtTop des besten bzw. letzten Scores). `hasData` nutzt `strengthSeries`. Läufe unverändert.
- [ ] **Step 4:** `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat: Wiederholungen und Gesamt im Fortschritt`.

### Task 4: Farbwelt Arena mit Kontrast-Test

**Files:**
- Modify: `src/ui/theme.css`, `vite.config.ts` (manifest `theme_color`/`background_color` = `#F6E7C8`)
- Create: `tests/ui/contrast.test.ts`

**Interfaces:**
- Produces CSS-Variablen in `:root` und im Dark-Block: `--bg`, `--fg`, `--surface`, `--border` (bestehend) plus `--card` (Terrakotta), `--gold`, `--on-accent` (Text auf card/gold).
  - Hell: bg `#F6E7C8`, fg `#1A1208`, surface `#FBF3E2`, border `#1A1208`, card `#F4A261`, gold `#FFD36E`, on-accent `#1A1208`.
  - Dunkel: bg `#1A1208`, fg `#F6E7C8`, surface `#2A1E12`, border `#F6E7C8`, card `#F4A261`, gold `#FFD36E`, on-accent `#1A1208`.

- [ ] **Step 1: Failing test** `tests/ui/contrast.test.ts`: liest `src/ui/theme.css` per `fs`, zieht die Hex-Werte aus dem `:root`-Block und aus dem `prefers-color-scheme: dark`-Block, und prüft WCAG-Kontrast ≥ 7 für die Paare fg/bg, fg/surface, on-accent/card, on-accent/gold, bg/fg (invertierte Flächen `.primary`, `.done-btn[aria-pressed]`) — je Modus. Zusätzlich: `--card` und `--gold` sind in beiden Blöcken definiert (auch wenn gleich).
- [ ] **Step 2:** `npx vitest run tests/ui/contrast.test.ts` → FAIL.
- [ ] **Step 3:** Implementieren: Variablen setzen; Rahmen `.card`, `.panel`, `.exercise`, Buttons 3px; Startseiten-Vorlagenkarten (`.card`) Hintergrund `--card`, Text `--on-accent`; `.big` Hintergrund `--gold`, Text `--on-accent`, Rahmen 3px `--border`; Ecken 14px bei Karten. Keine Schriftgrösse und keine Mindestgrösse wird kleiner. Bestwert-Klasse `.best` (Gold-Fläche, `--on-accent`, Rahmen) für Task 5.
- [ ] **Step 4:** `npx vitest run`; `npm run build` → PASS.
- [ ] **Step 5:** Commit `feat: Farbwelt Arena`.

### Task 5: Murmelius, Sprüche, Lorbeer und Animationen

**Files:**
- Create: `src/ui/Murmelius.tsx`, `src/logic/sayings.ts`, `public/maskottchen/.gitkeep`
- Modify: `src/ui/Home.tsx`, `src/ui/Workout.tsx`, `src/ui/Progress.tsx`, `src/ui/SetRow.tsx` (nur Klasse für Plopp), `src/ui/theme.css`
- Test: `tests/ui/murmelius.test.tsx`, `tests/logic/sayings.test.ts`, bestehende UI-Tests anpassen

**Interfaces:**
- Consumes: `hasNewBest` (Task 2), `.best`/Variablen (Task 4), Hinweis-Text aus `stagnationHint` (Task 3).
- Produces:
  - `type Pose = 'normal' | 'jubeln' | 'stark' | 'warten' | 'denken'`
  - `<Murmelius pose={Pose} say?={string} />` — `<img src={import.meta.env.BASE_URL + 'maskottchen/' + pose + '.png'} alt="">`, bei `onError` stattdessen Inline-SVG-Platzhalter (Helm mit Federkamm, `aria-hidden`). `say` als Sprechblase (normaler Text, `--fg` auf `--surface`, 3px Rahmen). Klasse `murmelius murmelius--<pose>`.
  - `SAYINGS: string[]` (8–12 Sprüche) und `sayingOfDay(date: Date): string` — gleicher Kalendertag → gleicher Spruch.
  - `<Laurel />` kleines SVG-Lorbeerzeichen, `aria-hidden`.

- [ ] **Step 1: Failing tests:**
  - `sayings.test.ts`: gleicher Tag zweimal → gleicher Spruch; alle Sprüche ohne "ß"; keiner enthält "musst", "solltest", "endlich", "faul", "versagt"; Länge 8–12; jeder Spruch ≤ 60 Zeichen.
  - `murmelius.test.tsx`: rendert img mit `maskottchen/jubeln.png`; nach `fireEvent.error(img)` ist kein img mehr da, aber ein svg; `say` erscheint als Text.
  - Home zeigt Murmelius `normal` mit `sayingOfDay`; Trainingsende zeigt `jubeln`, bei `hasNewBest` `stark`; Fortschritt-Detail: "Neuer Bestwert" → `stark` plus Lorbeer und Text "Bestwert"; "Seit N Wochen gleich" → `denken`; Fortschritt ohne Daten → `warten`.
  - theme.css: kein `infinite`; jede `animation:`-Regel steht in einem Block, der unter `@media (prefers-reduced-motion: reduce)` auf `animation: none` gesetzt wird (Test per Datei-Inhalt: enthält `prefers-reduced-motion: reduce` und `animation: none`).
- [ ] **Step 2:** `npx vitest run` → FAIL.
- [ ] **Step 3:** Implementieren. Sprüche: kurz, grossspurig-lustig, Schweizer Schreibweise, z.B. "Ave, Robin! Die Arena wartet.", "Murmelius ist bereit. Du auch?", "Heute wird gestemmt.". Animationen: `@keyframes hop` (Erscheinen, 0,4 s), `@keyframes cheer` (jubeln/stark, 0,5 s), `@keyframes plop` auf `.done-btn[aria-pressed='true']` (0,25 s). Bild max. 160px hoch auf Start, 200px am Trainingsende. Gesamt-gestemmt-Spruch im Fortschritt optional: bei totalKg ≥ 1000 "X,Y Tonnen gestemmt!" unter der Gesamt-Grafik.
- [ ] **Step 4:** `npx vitest run`; `npm run build` → PASS, `dist/` enthält `maskottchen/` nur wenn PNGs vorhanden (leerer Ordner ok).
- [ ] **Step 5:** Commit `feat: Murmelius Maximus mit Spruechen und Animationen`.
