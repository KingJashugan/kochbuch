# Kochbuch

Web-App für zwei: Gerichte aussuchen, daraus eine Einkaufsliste erstellen und festhalten, wann was gekocht wurde.

**App:** https://kingjashugan.github.io/kochbuch/

## Was sie kann

- **Gerichte:** Suche nach Gericht oder Zutat, Filter (neu, noch nie gekocht, lange nicht gekocht, schnell, vegetarisch, vegan), Sortierung, Portionen umrechnen, löschen und wiederherstellen
- **Einkauf:** mehrere Gerichte zusammenfassen, nach Abteilung sortieren, Basics getrennt prüfen, abhaken, eigene Einträge, teilen oder als Text kopieren
- **Verlauf:** wann welches Gericht gekocht wurde, auch mit nachträglichem Datum
- Funktioniert ohne Empfang und lässt sich auf den Startbildschirm legen

Verlauf und Einkaufsliste liegen in Stufe 1 nur im Browser des jeweiligen Geräts.

## Aufbau

| Ort | Inhalt |
|---|---|
| `daten/rezepte.json`, `daten/zutaten.json` | das Rezeptbuch |
| `js/mengen.js` | Einheiten, Addieren, Runden |
| `js/zustand.js` | Einkaufsliste, Abhaken, Verlauf, Export |
| `js/rezepte.js` | Datenprüfung, Filter, Sortierung |
| `js/speicher.js` | Speichern (wird in Stufe 2 an Firebase angebunden) |
| `js/app.js` | Oberfläche |
| `sw.js` | Betrieb ohne Empfang |

Kein Build-Schritt, keine Abhängigkeiten. `npm start` startet einen lokalen Server auf Port 8080, `npm test` prüft Logik und Rezeptdaten. Neue Rezepte: siehe [CLAUDE.md](CLAUDE.md).

## Stufen

1. Rezeptbuch, Einkaufsliste, Export, Verlauf (fertig)
2. Firebase: Anmeldung und gemeinsamer Stand auf beiden Geräten
3. Verdeckte Abstimmung mit Ausgleichsregel

Schrift: Gabarito, SIL Open Font License (`fonts/LICENSE-Gabarito.txt`).
