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

Zutaten, die in der App geändert wurden, liegen nur auf dem Gerät und **überdecken dort die Datei**. Andere sehen sie nicht.
Vor einer Änderung an einem vorhandenen Rezept fragen, ob es in der App angepasst wurde; dann muss dort
"Original wiederherstellen" angetippt werden. Soll eine Anpassung für alle gelten, gehört sie in `daten/rezepte.json`.

## Gericht löschen

In der App wird ein Gericht nur ausgeblendet (`geloescht` in `js/zustand.js`), weil sie nicht ins Repository schreiben kann.
Endgültig entfernt wird es hier: Eintrag aus `daten/rezepte.json` löschen, `npm test`. Zutaten bleiben stehen,
und der Verlauf zeigt weiterhin den gespeicherten Namen.

## Code

- `js/zustand.js` und `js/mengen.js` sind reine Funktionen ohne Browser-Zugriff; neue Logik dort ablegen und testen.
- Bewusst ohne Server, Datenbank und Anmeldung: Der Nutzer pflegt die Daten allein auf einem Gerät, andere sehen nur die Rezepte.
  Gemeinsamen Stand nicht ohne ausdrücklichen Wunsch wieder einbauen.
- Alles aus dem Speicher oder einer Sicherungsdatei nur durch `bereinige()` in den Zustand übernehmen.
- Neue externe Adressen (Skripte, Bilder, Verbindungen) brauchen einen Eintrag in der Content-Security-Policy in `index.html`.
- Texte aus Daten oder Eingaben in `js/app.js` immer mit `h()` maskieren.
- Neue Dateien in `DATEIEN` in `sw.js` eintragen, sonst fehlen sie ohne Empfang.
