import test from 'node:test';
import assert from 'node:assert/strict';
import { ausKarten, gleicherZustand, unterschied, vereine, wendeAn, zuKarten } from '../js/abgleich.js';
import { LEER } from '../js/zustand.js';

const start = {
  ...LEER,
  verlauf: [{ id: 'a1', rezept: 'curry', datum: '2026-12-01', name: 'Curry' }],
  auswahl: { suppe: { portionen: 2, seit: '2026-12-28' } },
  eigene: [{ id: 'b1', text: 'Milch', erledigt: false }],
};

test('Zustand übersteht den Weg ins Dokument und zurück', () => {
  assert.deepEqual(ausKarten(zuKarten(start)), start);
  assert.deepEqual(ausKarten(undefined), { ...LEER });
});

test('Unterschied enthält nur geänderte Einträge, auch Löschungen', () => {
  const neu = { ...start, eigene: [{ id: 'b1', text: 'Milch', erledigt: true }], auswahl: {} };
  const d = unterschied(start, neu);
  assert.deepEqual(d, [
    { bereich: 'auswahl', id: 'suppe', wert: undefined },
    { bereich: 'eigene', id: 'b1', wert: { text: 'Milch', erledigt: true } },
  ]);
  assert.ok(gleicherZustand(wendeAn(start, d), neu));
  assert.deepEqual(unterschied(start, structuredClone(start)), []);
});

test('Rückgängig lässt Änderungen des anderen Handys stehen', () => {
  const meins = { ...start, auswahl: {} };
  const zurueck = unterschied(meins, start);
  const inzwischen = wendeAn(meins, [{ bereich: 'gekauft', id: 'salz', wert: { etwas: 1 } }]);
  const danach = wendeAn(inzwischen, zurueck);
  assert.deepEqual(danach.auswahl, start.auswahl);
  assert.deepEqual(danach.gekauft, { salz: { etwas: 1 } });
});

test('Erstes Verbinden ergänzt nur Fehlendes und verdoppelt den Verlauf nicht', () => {
  const lokal = {
    ...LEER,
    verlauf: [{ id: 'z9', rezept: 'curry', datum: '2026-12-01', name: 'Curry' }, { id: 'z8', rezept: 'curry', datum: '2026-12-05', name: 'Curry' }],
    auswahl: { suppe: { portionen: 4, seit: '2026-12-20' }, curry: { portionen: 2, seit: '2026-12-28' } },
  };
  assert.deepEqual(vereine(start, lokal).map((x) => `${x.bereich}/${x.id}`), ['verlauf/z8', 'auswahl/curry']);
});
