import test from 'node:test';
import assert from 'node:assert/strict';
import { alsDatei, anzahl, ergaenzung, liesDatei } from '../js/sicherung.js';
import { wendeAn } from '../js/abgleich.js';
import { LEER } from '../js/zustand.js';

const eintrag = (i) => ({ id: `e${i}`, rezept: 'a', datum: `2026-12-0${i}`, name: 'A' });
const voll = { ...LEER, verlauf: [eintrag(1), eintrag(2)], geloescht: { b: '2026-12-03' },
  eigene: [{ id: 'x', text: 'Brot', erledigt: false }] };

test('Sicherung stellt auf einem leeren Gerät alles Dauerhafte wieder her', () => {
  const s = liesDatei(alsDatei(voll, '2026-12-30'));
  assert.equal(anzahl(s), 3);
  const danach = wendeAn(LEER, ergaenzung(LEER, s));
  assert.deepEqual(danach.verlauf, voll.verlauf);
  assert.deepEqual(danach.geloescht, voll.geloescht);
  assert.deepEqual(danach.eigene, []);
});

test('Einlesen ergänzt nur und verdoppelt nichts', () => {
  const s = liesDatei(alsDatei(voll, '2026-12-30'));
  const jetzt = { ...LEER, verlauf: [eintrag(2), eintrag(3)] };
  const danach = wendeAn(jetzt, ergaenzung(jetzt, s));
  assert.deepEqual(danach.verlauf.map((v) => v.id), ['e1', 'e2', 'e3']);
  assert.deepEqual(ergaenzung(danach, s), []);
});

test('Fremde oder kaputte Dateien werden abgelehnt oder gefiltert', () => {
  for (const t of ['', 'x', 'null', '[]', '{"verlauf":[]}']) assert.equal(liesDatei(t), null, t);
  const boese = liesDatei(JSON.stringify({ app: 'kochbuch', verlauf: [{ id: '"><img>', rezept: 'a', datum: '2026-12-01' }], geloescht: { a: 'x' } }));
  assert.equal(anzahl(boese), 0);
});
