# Kochbuch

Web-App: Gerichte aussuchen, daraus eine Einkaufsliste erstellen und festhalten, wann was gekocht wurde.

**App:** https://kingjashugan.github.io/kochbuch/

## Was sie kann

- **Gerichte:** Suche nach Gericht oder Zutat, Filter (neu, noch nie gekocht, lange nicht gekocht, schnell, vegetarisch, vegan), Sortierung, Portionen umrechnen, Zutaten und Mengen anpassen, löschen und wiederherstellen
- **Einkauf:** mehrere Gerichte zusammenfassen, nach Abteilung sortieren, Basics getrennt prüfen, abhaken, eigene Einträge, teilen oder als Text kopieren
- **Verlauf:** wann welches Gericht gekocht wurde, auch mit nachträglichem Datum
- Funktioniert ohne Empfang und lässt sich auf den Startbildschirm legen

## Daten und Sicherheit

- Es gibt keinen Server und keine Datenbank. Verlauf, Einkaufsliste und Anpassungen liegen nur im Browser des jeweiligen Geräts.
- Die Rezepte liegen in diesem öffentlichen Repository. Jede Person mit der Adresse sieht sie, ohne fremde Daten zu sehen oder zu ändern.
- Eine Content-Security-Policy lässt nur eigene Dateien zu; die App sendet nichts nach außen.
- **Sichern:** Verlauf → „Sicherung speichern“. Ohne Sicherung sind die Daten weg, wenn Gerät oder Browserdaten verloren gehen.

## Aufbau

| Ort | Inhalt |
|---|---|
| `daten/rezepte.json`, `daten/zutaten.json` | das Rezeptbuch |
| `js/mengen.js` | Einheiten, Addieren, Runden |
| `js/zustand.js` | Einkaufsliste, Abhaken, Verlauf, Export |
| `js/rezepte.js` | Datenprüfung, Filter, Sortierung |
| `js/speicher.js` | Ablage im Browser |
| `js/sicherung.js`, `js/abgleich.js` | Sicherungsdatei, Rückgängig |
| `js/app.js` | Oberfläche |
| `sw.js` | Betrieb ohne Empfang |

Kein Build-Schritt. `npm start` startet einen lokalen Server auf Port 8080, `npm test` prüft Logik und Rezeptdaten. Neue Rezepte: siehe [CLAUDE.md](CLAUDE.md).

## Stufen

1. Rezeptbuch, Einkaufsliste, Export, Verlauf (fertig)
2. Rezepte anpassen, Sicherungsdatei (fertig)

Schrift: Gabarito, SIL Open Font License (`fonts/LICENSE-Gabarito.txt`).
