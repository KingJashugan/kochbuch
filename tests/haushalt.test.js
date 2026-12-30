import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { istSchluessel, liesSchluessel, neuerSchluessel, regelText } from '../js/haushalt.js';

test('Schlüssel sind gültig und jedes Mal anders', () => {
  const viele = Array.from({ length: 200 }, neuerSchluessel);
  assert.ok(viele.every(istSchluessel));
  assert.equal(new Set(viele).size, 200);
});

test('Schlüssel aus Link oder reinem Text; Unsinn wird abgelehnt', () => {
  const k = neuerSchluessel();
  assert.equal(liesSchluessel(`  https://example.org/kochbuch/#haushalt=${k} `), k);
  assert.equal(liesSchluessel(k), k);
  for (const t of ['', 'stand', `${k}x`, k.slice(0, -1), 'https://example.org/#haushalt=stand', '../x']) {
    assert.equal(liesSchluessel(t), null, t);
  }
});

test('Die Vorlage im Repository entspricht den Regeln, die die App erzeugt', () => {
  const vorlage = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.equal(vorlage, regelText('HIER-STEHT-EUER-SCHLUESSEL'));
});
