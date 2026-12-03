# Lifemaxxxxing: Gymteil Version 1 (Bauplan)

Stand: 3. Dezember 2026. Gemeinsam erarbeitet von Robin und Claude.

## Warum es die App gibt

Robin will auf sein Leben zurückblicken und sagen können: "Das habe ich gut gemacht." Das soll nicht verbissen geschehen, sondern mit Freude. Der Weg ist das Ziel.

Robins Erfahrung: Fitness Vorhaben schläft er nach 2 bis 3 Mal ein, nicht weil er nicht könnte, sondern weil er es einfach nicht mehr macht. Eine frühere App (Lebensstats mit Freunden) lief technisch einwandfrei und hat sich trotzdem nicht durchgesetzt. Was dagegen seit Jahren hält, ist sein Vereinstraining: soziale Kontakte, Gewohnheit und Sport als mentaler Ausgleich. Wenn er fehlt, passiert nichts Schlimmes, er macht einfach keine Fortschritte.

Daraus folgt: Die App muss dazu führen, dass Robin sie länger als eine Woche benutzt. Das ist wichtiger als jede Funktion. Der Gymteil zielt genau auf die einzige Konsequenz, die Robin spürt, nämlich ausbleibende Fortschritte. Deshalb macht er Fortschritt sofort sichtbar.

## Erfolg

Robin trägt Ende Januar 2027 seine Trainings noch ein.

## Ziele für Version 1

- Ein Training starten: über eine Vorlage (z.B. "Oberkörper") oder frei, mit der Möglichkeit, jederzeit Übungen hinzuzufügen.
- Kraft (mit Gewichten) und Körpergewicht: Sätze mit Wiederholungen und Gewicht eintragen. Bei jeder Übung steht, was beim letzten Mal geschafft wurde. Die Werte vom letzten Mal sind vorausgefüllt, sodass Robin meistens nur bestätigen oder leicht anpassen muss.
- Laufen und Ausdauer: Distanz und Zeit eintragen, Tempo (min/km) wird berechnet.
- Fortschritt: pro Übung ein Verlauf des Gewichts, für Läufe ein Verlauf der Zeiten (z.B. 5 km).
- Vorlagen erstellen, bearbeiten, löschen.
- Backup: Export aller Daten als Datei und Import aus dieser Datei.

## Grundsätze (gelten für jede Entscheidung)

1. Eintragen eines Satzes dauert unter 20 Sekunden.
2. Ehrlich und konkret, nie beschämend. Keine roten Zahlen, keine Streaks, die auf null fallen, kein "du hast versagt". Ehrliche Hinweise sind erwünscht, z.B. "seit 3 Wochen gleich".
3. Die App lässt Robin schnell wieder los. Keine Elemente, die zum Verweilen verleiten.
4. Funktioniert allein, ohne Freunde oder andere Nutzer.
5. Grosse Schrift und starker Kontrast. Robin hat Achromatopsie (stark eingeschränkte Sehschärfe, keine Farbwahrnehmung). Informationen dürfen nie nur über Farbe vermittelt werden. Grosse Touchflächen, gut lesbare Zahlen.

## Nicht in Version 1 (kommt später)

Heute Bildschirm, Zielfindung und Zieldefinition, Wochenrückblick, Ideen für freie Abende (statt Scrollen), Erinnerungen innerhalb der App, Vitamin D Erinnerung, Leichtathletik Leistungen, Trainings pro Woche. Begründung: Zuerst prüfen, ob Robin den Kern wirklich benutzt, bevor die App wächst.

## Ansätze, die geprüft wurden

- A: Web App für den Homescreen mit eigenen Push Erinnerungen. Kein Mac nötig, aber Erinnerungen brauchen einen Server, deshalb mehr Aufwand.
- B: Echte iPhone App. Beste Erinnerungen, aber Mac nötig (Robin hat keinen), dazu ein kostenpflichtiges Apple Developer Konto, sonst läuft die App nur 7 Tage.
- C (gewählt): Web App für den Homescreen, Erinnerungen über die iPhone App "Erinnerungen", die einen Link zur App enthalten. Schnell auf dem Handy, kein Mac, keine Kosten. Später Umbau auf A möglich, sobald klar ist, dass Robin die App nutzt.

## Technik

- Gerät: iPhone, App wird über Safari "Zum Home Bildschirm" hinzugefügt (PWA mit Manifest und Icon, Vollbild ohne Browserleiste).
- Daten: lokal auf dem Gerät (IndexedDB). Kein Konto, kein Server.
- Hosting: gratis über GitHub Pages. Robin braucht ein GitHub Konto.
- Robin hat keinen Mac und programmiert nicht selbst. Claude Code baut, Robin testet auf dem iPhone.
- Sprache der App: Deutsch (Schweiz, ohne ß).

## Entscheidungen von Claude (bitte prüfen)

- Konkrete Technik (Framework, Diagrammbibliothek) wählt der Builder, Hauptsache leicht wartbar und ohne Server.
- Gewicht in kg, Schritte von 2,5 kg als Standard, frei änderbar.
- Hinweis zum Backup, wenn das letzte Backup länger als 30 Tage her ist (sachlich, nicht beschämend).
- Erinnerungen morgens, abends und sonntags richtet Robin in der iPhone App Erinnerungen ein. In Version 1 reicht für den Gymteil vor allem die Abendsicht.

## Offen für den Builder

Genaues Layout, Reihenfolge der Bildschirme, Datenmodell, Tests.
