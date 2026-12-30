import test from 'node:test';
import assert from 'node:assert/strict';
import { baueFassung, findeZutat, liesMenge, mitAnpassungen } from '../js/anpassen.js';
import * as Z from '../js/zustand.js';

const basis = {
  zwiebel: { name: 'Zwiebeln', abteilung: 'Obst & Gemüse', vorrat: true },
  ei: { name: 'Eier', abteilung: 'Kühlregal' },
};
const rezept = { id: 'a', name: 'A', portionen: 2, ernaehrung: 'vegan', zutaten: [{ zutat: 'zwiebel', menge: 1, einheit: 'Stück' }] };
const zeile = (name, menge = '', einheit = 'g', mehr = {}) => ({ name, menge, einheit, abteilung: 'Kühlregal', vorrat: false, hinweis: '', ...mehr });

test('Mengen werden in üblichen Schreibweisen gelesen', () => {
  assert.deepEqual(['1,5', '1.5', '½', '1½', '1/2', '1 1/2', '200'].map(liesMenge), [1.5, 1.5, 0.5, 1.5, 0.5, 1.5, 200]);
  assert.equal(liesMenge('  '), null);
  for (const t of ['abc', '0', '-1', '1/0']) assert.ok(Number.isNaN(liesMenge(t)), t);
});

test('Einzahl und Mehrzahl treffen dieselbe Zutat', () => {
  assert.equal(findeZutat('zwiebel ', basis), 'zwiebel');
  assert.equal(findeZutat('Ei', basis), 'ei');
  assert.equal(findeZutat('Feta', basis), null);
});

test('Fassung: ändern, entfernen und neue Zutat anlegen', () => {
  const { fassung } = baueFassung([zeile('Zwiebel', '2', 'Stück'), zeile('Feta', '100'), zeile('', '')], 'vegetarisch', basis, basis);
  assert.deepEqual(fassung.zutaten, [{ zutat: 'zwiebel', menge: 2, einheit: 'Stück' }, { zutat: 'feta', menge: 100, einheit: 'g' }]);
  assert.deepEqual(fassung.neu, { feta: { name: 'Feta', abteilung: 'Kühlregal', vorrat: false } });
  const { rezepte, zutaten } = mitAnpassungen([rezept], basis, { a: fassung });
  assert.equal(rezepte[0].angepasst, true);
  assert.equal(rezepte[0].ernaehrung, 'vegetarisch');
  assert.equal(zutaten.feta.name, 'Feta');
  const liste = Z.einkaufsliste(Z.setzePortionen(Z.LEER, 'a', 4, '2026-12-30'), rezepte, zutaten);
  assert.deepEqual(liste.map((e) => `${e.name} ${e.text}`), ['Zwiebeln 4 Stück', 'Feta 200 g']);
});

test('Fassung meldet unbrauchbare Eingaben', () => {
  const fehler = (z) => baueFassung(z, 'vegan', basis, basis).fehler;
  assert.match(fehler([zeile('', '2')]), /Name/);
  assert.match(fehler([zeile('Ei', 'viel')]), /keine Zahl/);
  assert.match(fehler([zeile('Ei', '2', '')]), /Einheit/);
  assert.match(fehler([zeile('')]), /mindestens eine/);
});

test('Ohne passende Fassung bleibt das Rezept aus der Datei', () => {
  const kaputt = { a: { ernaehrung: 'vegan', zutaten: [{ zutat: 'gibtsnicht' }], neu: {} } };
  assert.equal(mitAnpassungen([rezept], basis, kaputt).rezepte[0], rezept);
});

test('Fremde Werte aus der Datenbank werden verworfen', () => {
  const boese = '"><img src=x onerror=alert(1)>';
  const z = Z.bereinige({
    verlauf: [{ id: 'a', rezept: 'x', datum: 'kaputt' }],
    auswahl: { a: { portionen: boese, seit: '2026-01-01' }, b: { portionen: 2, seit: '2026-01-01' } },
    gekauft: { salz: { etwas: boese } },
    eigene: [{ id: boese, text: 'a', erledigt: false }, { id: 'ok-1', text: boese, erledigt: false }],
    geloescht: { [boese]: '2026-01-01' },
    angepasst: { a: { ernaehrung: 'vegan', zutaten: [{ zutat: boese }] }, b: { ernaehrung: boese, zutaten: [{ zutat: 'ei' }] } },
  });
  assert.deepEqual(Object.keys(z.auswahl), ['b']);
  assert.deepEqual(z.eigene.map((e) => e.id), ['ok-1']); // der Text wird beim Anzeigen maskiert
  assert.deepEqual([z.verlauf, z.gekauft, z.geloescht, z.angepasst], [[], {}, {}, {}]);
});
