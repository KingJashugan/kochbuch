# Kochbuch

Statische Web-App ohne Build-Schritt (GitHub Pages, ES-Module). Oberfläche, Bezeichner und Texte sind deutsch.
Vor jedem Commit `npm test` ausführen; der Test prüft auch alle Rezeptdaten.

Das Repository ist öffentlich: keine Zugangsdaten, E-Mail-Adressen oder persönlichen Angaben einchecken.

## Gericht hinzufügen

1. In `daten/rezepte.json` prüfen, ob es das Gericht schon gibt, auch unter ähnlichem Namen.
2. Zutaten auf vorhandene Kennungen in `daten/zutaten.json` abbilden ("rote Zwiebel" ist `zwiebel` mit `hinweis: "rot"`).
   Nur wirklich neue Zutaten anlegen, sonst fasst die Einkaufsliste sie nicht zusammen.
3. Fehlende oder unleserliche Mengen erfragen, nicht raten.
4. Eintrag anhängen, `hinzugefuegt` auf das heutige Datum setzen, `npm test`.

```json
{
  "id": "rotes-linsencurry",
  "name": "Rotes Linsencurry",
  "portionen": 2,
  "zeit": 30,
  "aufwand": "leicht",
  "ernaehrung": "vegan",
  "tags": ["Curry"],
  "hinzugefuegt": "2026-12-28",
  "quelle": null,
  "zutaten": [
    { "zutat": "rote-linsen", "menge": 200, "einheit": "g" },
    { "zutat": "salz" }
  ],
  "schritte": ["..."]
}
```

- `id` nie nachträglich ändern: Verlauf und Einkaufsliste verweisen darauf. Der `name` darf sich ändern.
- `portionen`: Portionszahl, für die die Mengen gelten.
- `aufwand`: leicht, mittel, aufwendig. `ernaehrung`: vegan, vegetarisch, fisch, fleisch.
- `einheit`: g, kg, ml, l, TL, EL, Stück, Dose, Glas, Packung, Becher, Bund, Zehe, Scheibe, Prise, Handvoll, Blatt.
  Ohne `menge` bedeutet "nach Geschmack".
- Je Zutat möglichst immer dieselbe Einheit verwenden, weil Stück und Gramm nicht addiert werden.
- Zutat: `name` (Mehrzahl, wie auf dem Einkaufszettel), `abteilung` (Liste in `js/rezepte.js`), `farbe` (für den Teller),
  `vorrat: true` für Basics, die man meist da hat (Zwiebeln, Knoblauch, Öl, Butter, Gewürze). Sie stehen im Rezept und auf der
  Einkaufsliste getrennt unter "Basics: noch da?". Alles andere gilt als gezielter Einkauf für das Gericht.

**Gerichte aus fremden Quellen (z. B. KptnCook):** nur Name, Zutaten, Mengen, Zeit und eigene Schlagworte übernehmen.
`quelle: { "name": "KptnCook", "url": "https://..." }` setzen (`url` nur, wenn ein Link vorliegt) und `schritte` weglassen. Keine Originaltexte oder Fotos.

## Anpassungen aus der App

Zutaten, die in der App geändert wurden, stehen im Firestore-Dokument unter `angepasst` und **überdecken die Datei**.
Vor jeder Änderung an einem vorhandenen Rezept dort nachsehen (Lesen ist offen, Adresse aus `js/firebase-config.js`):
`https://firestore.googleapis.com/v1/projects/<projectId>/databases/(default)/documents/haushalt/stand?key=<apiKey>`.
Gibt es eine Fassung, gilt sie als aktueller Stand; dem Nutzer sagen, dass er sie in der App mit
"Original wiederherstellen" verwerfen muss, damit eine Änderung an der Datei sichtbar wird.

Alles aus der Datenbank ist fremde Eingabe: nur durch `bereinige()` in den Zustand übernehmen.

## Gericht löschen

In der App wird ein Gericht nur ausgeblendet (`geloescht` in `js/zustand.js`), weil sie nicht ins Repository schreiben kann.
Endgültig entfernt wird es hier: Eintrag aus `daten/rezepte.json` löschen, `npm test`. Zutaten bleiben stehen,
und der Verlauf zeigt weiterhin den gespeicherten Namen.

## Code

- `js/zustand.js` und `js/mengen.js` sind reine Funktionen ohne Browser-Zugriff; neue Logik dort ablegen und testen.
- Gemeinsamer Stand: ein Firestore-Dokument `haushalt/stand`. Geschrieben werden nur einzelne Einträge (`js/abgleich.js`),
  nie der ganze Zustand, sonst überschreiben sich die beiden Handys. Neue Bereiche in `BEREICHE` und in `bereinige()` eintragen.
- `vendor/firebase.js` nicht von Hand ändern: `werkzeug/firebase-paket.js` anpassen, dann `npm install && npm run firebase-paket`.
- Abgleich testen: Firestore-Emulator auf Port 8085 und `http://localhost:8080/?emulator`. Ohne den Zusatz bleibt die App auf
  `localhost` rein lokal, damit Tests nie in die echten Daten schreiben.
- Bewusst ohne Anmeldung. Neue Bereiche müssen auch in `firestore.rules` stehen; der Nutzer veröffentlicht die Regeln selbst.
- Neue externe Adressen (Skripte, Bilder, Verbindungen) brauchen einen Eintrag in der Content-Security-Policy in `index.html`.
  Für Tests mit dem Emulator `http://localhost:8085` nur in einer Kopie ergänzen, nie in der echten Datei.
- Texte aus Daten oder Eingaben in `js/app.js` immer mit `h()` maskieren.
- Neue Dateien in `DATEIEN` in `sw.js` eintragen, sonst fehlen sie ohne Empfang.
