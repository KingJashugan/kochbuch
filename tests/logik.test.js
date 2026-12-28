import test from 'node:test';
import assert from 'node:assert/strict';
import { addiere, alsBedarf, mengenText, zahl } from '../js/mengen.js';
import { heute, tageZwischen, vorText } from '../js/datum.js';
import { mitVerlauf, waehleAus } from '../js/rezepte.js';
import * as Z from '../js/zustand.js';

const HEUTE = '2026-12-28';
const zutaten = {
  zwiebel: { name: 'Zwiebeln', abteilung: 'Obst & Gemüse' },
  tomate: { name: 'Tomaten', abteilung: 'Obst & Gemüse' },
  kokosmilch: { name: 'Kokosmilch', abteilung: 'Konserven & Gläser' },
  salz: { name: 'Salz', abteilung: 'Gewürze, Öl & Backen', vorrat: true },
};
const curry = { id: 'curry', name: 'Curry', portionen: 2, zeit: 30, ernaehrung: 'vegan', hinzugefuegt: '2026-12-20', zutaten: [
  { zutat: 'zwiebel', menge: 1, einheit: 'Stück' }, { zutat: 'tomate', menge: 200, einheit: 'g' },
  { zutat: 'kokosmilch', menge: 1, einheit: 'Dose' }, { zutat: 'salz' }] };
const suppe = { id: 'suppe', name: 'Suppe', portionen: 2, zeit: 45, ernaehrung: 'fleisch', hinzugefuegt: '2026-01-01', zutaten: [
  { zutat: 'zwiebel', menge: 2, einheit: 'Stück' }, { zutat: 'tomate', menge: 0.3, einheit: 'kg' }, { zutat: 'salz' }] };
const alle = [curry, suppe];
const liste = (z) => Object.fromEntries(Z.einkaufsliste(z, alle, zutaten).map((e) => [e.id, e]));
const beide = () => Z.setzePortionen(Z.setzePortionen(Z.LEER, 'curry', 2, HEUTE), 'suppe', 2, HEUTE);

test('gleiche Größenart wird addiert, verschiedene bleibt getrennt', () => {
  const g = addiere(alsBedarf({ menge: 200, einheit: 'g' }), alsBedarf({ menge: 0.3, einheit: 'kg' }));
  assert.equal(mengenText(g), '500 g');
  assert.equal(mengenText(addiere(g, alsBedarf({ menge: 2, einheit: 'Stück' }))), '500 g + 2 Stück');
  assert.equal(mengenText(alsBedarf({ menge: 1500, einheit: 'g' })), '1,5 kg');
  assert.equal(mengenText(alsBedarf({ menge: 4, einheit: 'TL' })), '1 EL + 1 TL');
  assert.equal(mengenText(alsBedarf({ menge: 1, einheit: 'EL' }, 0.5)), '½ EL');
  assert.equal(mengenText({ etwas: 2 }), 'etwas');
  assert.equal(zahl(1.5), '1½');
});

test('beim Einkauf wird Zählbares aufgerundet, im Rezept nicht', () => {
  const halb = alsBedarf({ menge: 1, einheit: 'Dose' }, 1.5);
  assert.equal(mengenText(halb), '1½ Dosen');
  assert.equal(mengenText(halb, { einkauf: true }), '2 Dosen');
  const drittel = addiere(addiere({ Dose: 1 / 3 }, { Dose: 1 / 3 }), { Dose: 1 / 3 });
  assert.equal(mengenText(drittel, { einkauf: true }), '1 Dose');
});

test('Einkaufsliste fasst Gerichte zusammen und rechnet Portionen um', () => {
  const l = liste(Z.setzePortionen(beide(), 'curry', 4, HEUTE));
  assert.equal(l.zwiebel.text, '4 Stück');
  assert.equal(l.tomate.text, '700 g');
  assert.deepEqual(l.zwiebel.fuer, ['Curry', 'Suppe']);
});

test('Haken fällt weg, wenn später mehr gebraucht wird', () => {
  let z = Z.setzePortionen(Z.LEER, 'curry', 2, HEUTE);
  z = Z.hakeAb(z, liste(z).zwiebel);
  assert.equal(liste(z).zwiebel.erledigt, true);
  z = Z.setzePortionen(z, 'suppe', 2, HEUTE);
  assert.equal(liste(z).zwiebel.erledigt, false);
});

test('Gekochtes verbraucht seine Zutaten, der Rest bleibt abgehakt', () => {
  let z = beide();
  z = Z.hakeAb(z, liste(z).zwiebel);
  z = Z.gekocht(z, suppe, HEUTE, '1');
  assert.equal(z.auswahl.suppe, undefined);
  assert.equal(liste(z).zwiebel.text, '1 Stück');
  assert.equal(liste(z).zwiebel.erledigt, true);
  z = Z.setzePortionen(z, 'suppe', 2, HEUTE);
  assert.equal(liste(z).zwiebel.erledigt, false);
});

test('Nachtrag aus der Vergangenheit lässt die Planung stehen; keine Doppeleinträge am selben Tag', () => {
  let z = Z.gekocht(beide(), curry, '2026-12-01', '1');
  assert.ok(z.auswahl.curry);
  assert.equal(z.verlauf.length, 1);
  assert.equal(Z.gekocht(z, curry, '2026-12-01', '2').verlauf.length, 1);
});

test('Löschen blendet das Gericht aus, leert die Planung und behält den Verlauf', () => {
  let z = Z.gekocht(beide(), curry, '2026-12-01', '1');
  z = Z.loescheRezept(z, 'curry', HEUTE);
  assert.equal(Z.istGeloescht(z, curry), true);
  assert.equal(Z.istGeloescht(z, suppe), false);
  assert.equal(z.auswahl.curry, undefined);
  assert.equal(z.verlauf[0].name, 'Curry');
  assert.equal(liste(z).kokosmilch, undefined);
  assert.equal(Z.istGeloescht(z, { ...curry, hinzugefuegt: '2026-12-29' }), false);
  assert.equal(Z.istGeloescht(Z.stelleWiederHer(z, 'curry'), curry), false);
});

test('Export enthält nur Offenes, nach Abteilung, Basics zuletzt', () => {
  let z = Z.ergaenze(beide(), ' Spülmittel ', 'e');
  z = Z.hakeAb(z, liste(z).kokosmilch);
  assert.equal(Z.exportText(z, alle, zutaten),
    'Einkaufsliste\nFür: Curry (2 P.), Suppe (2 P.)\n\nObst & Gemüse\n- Tomaten: 500 g\n- Zwiebeln: 3 Stück\n\n'
    + 'Außerdem\n- Spülmittel\n\nBasics: noch da?\n- Salz: etwas');
  assert.equal(Z.exportText(Z.leereListe(z), alle, zutaten), '');
});

test('Verlauf bestimmt zuletzt, Häufigkeit, neu und Reihenfolge', () => {
  const verlauf = [{ id: '1', rezept: 'suppe', datum: '2026-10-01' }, { id: '2', rezept: 'suppe', datum: '2026-09-01' }];
  const r = mitVerlauf(alle, verlauf, HEUTE);
  assert.deepEqual([r[1].zuletzt, r[1].wieOft, r[1].neu, r[1].langeHer], ['2026-10-01', 2, false, true]);
  assert.deepEqual([r[0].zuletzt, r[0].neu], [null, true]);
  const namen = (o) => waehleAus(r, zutaten, o).map((x) => x.id);
  assert.deepEqual(namen({}), ['curry', 'suppe']);
  assert.deepEqual(namen({ sortierung: 'oft' }), ['suppe', 'curry']);
  assert.deepEqual(namen({ suche: 'KOKOS' }), ['curry']);
  assert.deepEqual(namen({ filter: ['vegetarisch', 'neu'] }), ['curry']);
  assert.deepEqual(namen({ filter: ['lange'] }), ['suppe']);
});

test('Datum rechnet in Kalendertagen, auch über die Zeitumstellung', () => {
  assert.equal(tageZwischen('2026-03-28', '2026-03-30'), 2);
  assert.equal(heute(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  assert.equal(vorText('2026-12-27', HEUTE), 'gestern');
  assert.equal(vorText('2026-12-05', HEUTE), 'vor 23 Tagen');
  assert.equal(vorText('2026-10-01', HEUTE), 'vor 2 Monaten');
});

test('beschädigter Speicher ergibt einen leeren, gültigen Zustand', () => {
  assert.deepEqual(Z.bereinige({ verlauf: 'x', auswahl: [] }), { ...Z.LEER });
  assert.deepEqual(Z.bereinige(null), { ...Z.LEER });
});
