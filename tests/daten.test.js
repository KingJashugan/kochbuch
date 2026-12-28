import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pruefeDaten } from '../js/rezepte.js';

const lies = (datei) => JSON.parse(readFileSync(new URL(`../daten/${datei}`, import.meta.url), 'utf8'));

test('Rezepte und Zutaten sind vollständig und stimmig', () => {
  assert.deepEqual(pruefeDaten(lies('rezepte.json'), lies('zutaten.json')), []);
});

test('Prüfung findet typische Fehler', () => {
  const zutaten = { salz: { name: 'Salz', abteilung: 'Sonstiges', farbe: '#ffffff' } };
  const rezept = { id: 'a', name: 'A', portionen: 2, ernaehrung: 'vegan', hinzugefuegt: '2026-02-30',
    zutaten: [{ zutat: 'zucker', menge: 1, einheit: 'Pfund' }] };
  const text = pruefeDaten([rezept, rezept], zutaten).join('\n');
  for (const teil of ['mehrfach', 'JJJJ-MM-TT', 'fehlt in zutaten.json', 'unbekannte Einheit']) {
    assert.ok(text.includes(teil), teil);
  }
});
