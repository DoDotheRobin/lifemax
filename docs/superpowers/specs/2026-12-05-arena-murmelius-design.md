# Design: Farbwelt "Arena" und Maskottchen Murmelius Maximus

Stand: 2026-12-05. Kleine Änderung an der bestehenden App (Gymteil v1).

## Warum

Robin findet die App barrierefrei, aber langweilig. Er wünscht sich mehr Farbe und ein Maskottchen wie bei Lern-Apps. Gewählt: Farbwelt "Arena" und das Murmeltier "Murmelius Maximus" in Gladiatorenausrüstung (Helm mit Federkamm, runder Schild, Hantel statt Schwert).

## Ziele

- Wärmere, farbigere Oberfläche im Stil "Arena": Sand, Terrakotta, Gold, dicke dunkle Rahmen.
- Murmelius erscheint an wenigen, sinnvollen Stellen und reagiert auf das, was Robin tut.
- Kleine Animationen, die Freude machen, ohne aufzuhalten.

## Nicht-Ziele

- Keine neuen Funktionen, keine Änderung an Daten, Logik oder Backup.
- Keine eigene Schriftart (wäre zusätzlicher Download; Systemschrift bleibt).
- Neues App-Symbol erst, wenn `app-symbol.png` geliefert ist (eigener kleiner Schritt).

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es funktioniert)

- Kontrast unter 7:1 oder Information nur über Farbe.
- Murmelius tadelt, drängelt oder macht ein schlechtes Gewissen.
- Endlos laufende Animationen oder Animationen, die das Eintragen verlangsamen.
- Schrift oder Knöpfe kleiner als heute.

## Ansätze

1. **Nur Farben und Formen (CSS)**: schnell, aber kein Maskottchen. Verworfen, Robin will Murmelius.
2. **Farben plus Maskottchen als Bilder mit Platzhalter (gewählt)**: Farben jetzt, Murmelius als Bauteil, das seine PNG-Bilder lädt und bis dahin einen gezeichneten Platzhalter-Helm zeigt. Die Bilder werden später nur in einen Ordner gelegt.
3. **Maskottchen komplett als gezeichnetes SVG**: animierbar in Einzelteilen, aber sieht schlechter aus als die ChatGPT-Bilder. Verworfen.

## Farben (Arena)

Hell "Arena" und dunkel "Nachtarena", je nach iPhone-Einstellung.

| Rolle | Hell | Dunkel |
|---|---|---|
| Hintergrund | Sand #F6E7C8 | Nachtbraun #1A1208 |
| Text | #1A1208 | #F6E7C8 |
| Fläche (Eingaben, Knöpfe) | #FBF3E2 | #2A1E12 |
| Rahmen | #1A1208, 3px | #F6E7C8, 3px |
| Karte Vorlage | Terrakotta #F4A261, Text #1A1208 | gleich |
| Hauptknopf, Bestwert | Gold #FFD36E, Text #1A1208 | gleich |

Alle Text/Hintergrund-Paare werden in einem automatischen Test auf mindestens 7:1 geprüft.

Zweites Erkennungsmerkmal neben Farbe: Bestwert immer mit Lorbeerkranz-Zeichen und Wort "Bestwert"; Hauptknopf zusätzlich grösser und fett.

## Murmelius

- Bauteil `Murmelius` mit Pose: `normal`, `jubeln`, `stark`, `warten`, `denken`.
- Bilder unter `public/maskottchen/<pose>.png`, offline mitgespeichert. Fehlt ein Bild, zeigt es den gezeichneten Platzhalter (Helm mit Federkamm). Bild ist Dekoration (`alt=""`); Sprechblasentext ist normaler, lesbarer Text.
- Stellen:
  - Start: `normal` mit Sprechblase. Spruch aus einer festen Liste, pro Tag einer (wechselt nicht bei jedem Öffnen).
  - Training beendet: `jubeln`; gab es einen neuen Bestwert, `stark`.
  - Fortschritt: bei "Neuer Bestwert" `stark`, bei "Seit N Wochen gleich" `denken`, ohne Daten `warten`.
- Sprüche: kurz, grossspurig-lustig, Schweizer Schreibweise ("ss"), nie vorwurfsvoll. Beispiele: "Ave, Robin! Die Arena wartet.", "Murmelius ist bereit. Du auch?", "Heute wird gestemmt."

## Animationen

- Nur CSS, kurz (unter 0,6 s), einmalig, nie in Endlosschleife.
- Murmelius hüpft beim Erscheinen kurz; `jubeln` springt; Haken beim Abhaken eines Satzes "ploppt".
- Bei "Bewegung reduzieren" (prefers-reduced-motion) keine Animationen.

## Zusatz: Startwerte und Wiederholungen im Fortschritt (Robin: "C, beides")

Warum: Oft steigen zuerst die Wiederholungen, erst später das Gewicht. Heute zeigt der Fortschritt nur das Höchstgewicht und meldet dann "Seit N Wochen gleich", obwohl Robin stärker wird. Ausserdem startet jede neue Übung fix mit 3 × 10 × 20 kg.

### A) Startwerte beim Anlegen

- Formular "Neue Übung": nach Name und Art zusätzlich Sätze (Standard 3), Wdh (Standard 10) und bei Art Gewicht kg (Standard 20), mit denselben grossen − / + Knöpfen wie im Training. Bei Lauf keine Startwerte.
- Datenmodell: `Exercise` bekommt optional `start?: { sets: number; reps: number; weightKg: number | null }`. Alte Daten und alte Backups ohne `start` bleiben gültig. Backup-Prüfung akzeptiert das Feld, wenn vorhanden und gültig.
- Vorausfüllen: letzte Sätze haben Vorrang; gibt es keine, dann `start`; sonst wie heute 3 × 10 (× 20 kg).

### B) Wiederholungen im Fortschritt

Für Übungen mit Gewicht drei Grafiken untereinander, jede mit Überschrift und Zahlen in Worten:
1. **Gewicht**: schwerstes Gewicht pro Training (wie heute).
2. **Wiederholungen beim schwersten Gewicht**: höchste Wdh unter den Sätzen mit diesem Gewicht.
3. **Gesamt gestemmt**: Summe aus Wdh × kg aller Sätze eines Trainings, z.B. "1840 kg". Murmelius-Spruch dazu erlaubt ("1,8 Tonnen gestemmt!").

Für Körpergewicht: **Wiederholungen** (höchste pro Training, wie heute) und **Gesamt-Wiederholungen** pro Training.

Bestwert und "Seit N Wochen gleich" vergleichen neu so: besser ist ein Training mit höherem Gewicht, oder bei gleichem Gewicht mit mehr Wiederholungen. Bei Körpergewicht: mehr Wiederholungen. Diese Regel gilt auch für Murmelius' "stark"-Pose am Trainingsende.

## Dem Bauenden überlassen

- Genaue Spruchliste (8 bis 12 Sprüche) im Rahmen der Regeln oben.
- Form des Platzhalters und des Lorbeer-Zeichens (einfaches SVG).
- Ob Bestwert beim Trainingsende aus vorhandener Logik ableitbar ist; sonst dort immer `jubeln`.
