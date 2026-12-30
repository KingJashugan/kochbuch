import test from 'node:test';
import assert from 'node:assert/strict';
import { TAGE, merke, rueckholung } from '../js/sicherung.js';
import { wendeAn } from '../js/abgleich.js';
import { LEER } from '../js/zustand.js';

const eintrag = (i) => ({ id: `e${i}`, rezept: 'a', datum: '2026-12-01', name: 'A' });
const stand = (n) => ({ ...LEER, verlauf: Array.from({ length: n }, (_, i) => eintrag(i)) });

test('je Tag eine Sicherung, höchstens 14, leere Stände zählen nicht', () => {
  let liste = [];
  for (let tag = 1; tag <= 20; tag += 1) liste = merke(liste, stand(3), `2026-12-${String(tag).padStart(2, '0')}`);
  assert.equal(liste.length, TAGE);
  assert.equal(liste[0].datum, '2026-12-20');
  assert.deepEqual(merke(liste, stand(0), '2026-12-21'), liste);
});

test('ein plötzlicher Verlust überschreibt die Sicherung des Tages nicht', () => {
  const liste = merke([], stand(8), '2026-12-30');
  assert.equal(merke(liste, stand(2), '2026-12-30')[0].verlauf.length, 8);
  assert.equal(merke(liste, stand(7), '2026-12-30')[0].verlauf.length, 7);
});

test('Zurückholen ergänzt Fehlendes und lässt Neueres stehen', () => {
  const [sicherung] = merke([], stand(3), '2026-12-29');
  const jetzt = { ...LEER, verlauf: [eintrag(9)], eigene: [{ id: 'x', text: 'Brot', erledigt: false }] };
  const danach = wendeAn(jetzt, rueckholung(jetzt, sicherung));
  assert.deepEqual(danach.verlauf.map((v) => v.id), ['e0', 'e1', 'e2', 'e9']);
  assert.equal(danach.eigene.length, 1);
  assert.deepEqual(rueckholung(danach, sicherung), []);
});
