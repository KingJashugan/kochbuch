import { istDatum, tageZwischen } from './datum.js';
import { EINHEITEN } from './mengen.js';

export const ABTEILUNGEN = [
  'Obst & Gemüse', 'Brot & Backwaren', 'Kühlregal', 'Fleisch & Fisch', 'Tiefkühl',
  'Nudeln, Reis & Hülsenfrüchte', 'Konserven & Gläser', 'Gewürze, Öl & Backen', 'Sonstiges',
];
export const AUFWAND = ['leicht', 'mittel', 'aufwendig'];
export const ERNAEHRUNG = ['vegan', 'vegetarisch', 'fisch', 'fleisch'];
export const NEU_TAGE = 14;
export const LANGE_TAGE = 30;

/** Prüft die Datendateien und liefert eine Liste verständlicher Fehlermeldungen. */
export function pruefeDaten(rezepte, zutaten) {
  const fehler = [];
  for (const [id, z] of Object.entries(zutaten)) {
    const melde = (t) => fehler.push(`Zutat "${id}": ${t}`);
    if (!/^[a-z0-9-]+$/.test(id)) melde('Kennung nur aus a-z, 0-9 und Bindestrich');
    if (!z.name) melde('name fehlt');
    if (!ABTEILUNGEN.includes(z.abteilung)) melde(`unbekannte Abteilung "${z.abteilung}"`);
    if (!/^#[0-9a-f]{6}$/i.test(z.farbe ?? '')) melde('farbe muss wie #aabbcc aussehen');
  }
  const doppelt = (liste, was) => {
    const gesehen = new Set();
    for (const wert of liste) {
      if (gesehen.has(wert)) fehler.push(`${was} "${wert}" kommt mehrfach vor`);
      gesehen.add(wert);
    }
  };
  doppelt(rezepte.map((r) => r.id), 'Rezept-Kennung');
  doppelt(rezepte.map((r) => r.name?.toLowerCase()), 'Rezeptname');
  doppelt(Object.values(zutaten).map((z) => z.name?.toLowerCase()), 'Zutatenname');

  for (const r of rezepte) {
    const melde = (t) => fehler.push(`Rezept "${r.id}": ${t}`);
    if (!/^[a-z0-9-]+$/.test(r.id ?? '')) melde('id nur aus a-z, 0-9 und Bindestrich');
    if (!r.name) melde('name fehlt');
    if (!(Number.isInteger(r.portionen) && r.portionen > 0)) melde('portionen muss eine ganze Zahl sein');
    if (r.zeit != null && !(r.zeit > 0)) melde('zeit muss in Minuten angegeben sein');
    if (r.aufwand != null && !AUFWAND.includes(r.aufwand)) melde(`unbekannter aufwand "${r.aufwand}"`);
    if (!ERNAEHRUNG.includes(r.ernaehrung)) melde(`unbekannte ernaehrung "${r.ernaehrung}"`);
    if (!istDatum(r.hinzugefuegt ?? '')) melde('hinzugefuegt muss JJJJ-MM-TT sein');
    if (r.quelle && !r.quelle.name) melde('quelle braucht einen name');
    if (r.quelle?.url != null && !/^https:\/\//.test(r.quelle.url)) melde('quelle.url muss mit https:// beginnen');
    if (r.quelle && r.schritte?.length) melde('Gerichte mit fremder quelle verweisen auf die Schritte, statt sie zu kopieren');
    if (!r.zutaten?.length) melde('zutaten fehlen');
    for (const z of r.zutaten ?? []) {
      if (!Object.hasOwn(zutaten, z.zutat)) melde(`Zutat "${z.zutat}" fehlt in zutaten.json`);
      if (z.menge == null && z.einheit != null) melde(`"${z.zutat}" hat eine Einheit ohne Menge`);
      if (z.menge != null && !(z.menge > 0)) melde(`"${z.zutat}" braucht eine Menge über 0`);
      if (z.menge != null && !EINHEITEN.includes(z.einheit)) melde(`"${z.zutat}" hat unbekannte Einheit "${z.einheit}"`);
    }
  }
  return fehler;
}

/** Ergänzt jedes Rezept um zuletzt / wieOft / neu aus dem Verlauf. */
export function mitVerlauf(rezepte, verlauf, heute) {
  return rezepte.map((r) => {
    const tage = verlauf.filter((v) => v.rezept === r.id).map((v) => v.datum).sort();
    const zuletzt = tage.at(-1) ?? null;
    return {
      ...r, zuletzt, wieOft: tage.length,
      neu: tageZwischen(r.hinzugefuegt, heute) < NEU_TAGE,
      langeHer: zuletzt !== null && tageZwischen(zuletzt, heute) >= LANGE_TAGE,
    };
  });
}

export const FILTER = {
  neu: ['Neu', (r) => r.neu],
  nie: ['Noch nie gekocht', (r) => r.wieOft === 0],
  lange: ['Lange nicht gekocht', (r) => r.langeHer],
  schnell: ['Bis 30 Minuten', (r) => r.zeit != null && r.zeit <= 30],
  vegetarisch: ['Vegetarisch', (r) => r.ernaehrung === 'vegetarisch' || r.ernaehrung === 'vegan'],
  vegan: ['Vegan', (r) => r.ernaehrung === 'vegan'],
};

const nachName = (a, b) => a.name.localeCompare(b.name, 'de');
const vergleiche = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export const SORTIERUNG = {
  // Noch nie gekochte Gerichte haben kein Datum und stehen deshalb vorn.
  laengste: ['Am längsten her', (a, b) => vergleiche(a.zuletzt ?? '', b.zuletzt ?? '')],
  neueste: ['Neu hinzugefügt', (a, b) => vergleiche(b.hinzugefuegt, a.hinzugefuegt)],
  oft: ['Am häufigsten gekocht', (a, b) => b.wieOft - a.wieOft],
  zeit: ['Am schnellsten', (a, b) => (a.zeit ?? Infinity) - (b.zeit ?? Infinity) || 0],
  name: ['A bis Z', () => 0],
};

const einfach = (t) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ß', 'ss');

export function waehleAus(rezepte, zutaten, { suche = '', filter = [], sortierung = 'laengste' } = {}) {
  const worte = einfach(suche).split(/\s+/).filter(Boolean);
  const vergleich = (SORTIERUNG[sortierung] ?? SORTIERUNG.laengste)[1];
  return rezepte
    .filter((r) => filter.every((f) => FILTER[f]?.[1](r) ?? true))
    .filter((r) => {
      const text = einfach([r.name, ...(r.tags ?? []), ...r.zutaten.map((z) => zutaten[z.zutat].name)].join(' '));
      return worte.every((w) => text.includes(w));
    })
    .sort((a, b) => vergleich(a, b) || nachName(a, b));
}
