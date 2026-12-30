# Kochbuch

Web-App für zwei: Gerichte aussuchen, daraus eine Einkaufsliste erstellen und festhalten, wann was gekocht wurde.

**App:** https://kingjashugan.github.io/kochbuch/

## Was sie kann

- **Gerichte:** Suche nach Gericht oder Zutat, Filter (neu, noch nie gekocht, lange nicht gekocht, schnell, vegetarisch, vegan), Sortierung, Portionen umrechnen, Zutaten und Mengen anpassen, löschen und wiederherstellen
- **Einkauf:** mehrere Gerichte zusammenfassen, nach Abteilung sortieren, Basics getrennt prüfen, abhaken, eigene Einträge, teilen oder als Text kopieren
- **Verlauf:** wann welches Gericht gekocht wurde, auch mit nachträglichem Datum
- Funktioniert ohne Empfang und lässt sich auf den Startbildschirm legen

Es gibt keine Anmeldung. Ein geheimer Haushaltsschlüssel verbindet eure Handys.

## Einrichten

1. Auf dem ersten Handy: „Gemeinsam nutzen“ → „Neuen Haushalt anlegen“.
2. „Regeln kopieren“, in der Firebase Console unter Firestore → Rules einfügen und veröffentlichen.
3. „Link teilen“ und den Link auf dem zweiten Handy öffnen oder dort einfügen.

`firestore.rules` ist nur die Vorlage. Die Fassung mit eurem Schlüssel darf nicht in dieses Repository.

## Sicherheit

- Nur wer den Schlüssel kennt, kann den gemeinsamen Stand lesen und ändern. Wer den Link weitergibt, gibt den Zugriff weiter.
- Ist der Link in falsche Hände geraten: Schlüssel entfernen, neuen Haushalt anlegen, neue Regeln veröffentlichen.
- Werte aus der Datenbank werden vor der Anzeige geprüft; eine Content-Security-Policy lässt nur eigene Dateien zu.
- Jedes Gerät sichert Verlauf und Anpassungen für 14 Tage (Verlauf → Sicherungen).

## Aufbau

| Ort | Inhalt |
|---|---|
| `daten/rezepte.json`, `daten/zutaten.json` | das Rezeptbuch |
| `js/mengen.js` | Einheiten, Addieren, Runden |
| `js/zustand.js` | Einkaufsliste, Abhaken, Verlauf, Export |
| `js/rezepte.js` | Datenprüfung, Filter, Sortierung |
| `js/speicher.js` | Kopie im Browser |
| `js/cloud.js`, `js/abgleich.js` | gemeinsamer Stand über Firebase |
| `vendor/firebase.js` | gebündelte Firebase-Bibliothek (Apache-2.0) |
| `js/app.js` | Oberfläche |
| `sw.js` | Betrieb ohne Empfang |

Kein Build-Schritt. `npm start` startet einen lokalen Server auf Port 8080, `npm test` prüft Logik und Rezeptdaten. Neue Rezepte: siehe [CLAUDE.md](CLAUDE.md).

## Stufen

1. Rezeptbuch, Einkaufsliste, Export, Verlauf (fertig)
2. Firebase: gemeinsamer Stand auf beiden Geräten (fertig)
3. Verdeckte Abstimmung mit Ausgleichsregel

Schrift: Gabarito, SIL Open Font License (`fonts/LICENSE-Gabarito.txt`).
