// Rezepte in der App anpassen. Die Rezeptdatei auf GitHub bleibt unverändert; gespeichert wird
// je Gericht eine Fassung { ernaehrung, zutaten, neu }, die die Datei überdeckt.
import { ABTEILUNGEN } from './rezepte.js';

const FARBE = ['#4f8a3c', '#d9a35b', '#f4e3a1', '#a8483a', '#8fbcd4', '#f0c95c', '#cf4b2b', '#b08d3e', '#b9a7b2'];
const BRUECHE = { '¼': 0.25, '½': 0.5, '¾': 0.75 };

const einfach = (t) => t.trim().toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue')
  .replaceAll('ß', 'ss').normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');

/** Leer ergibt null (nach Geschmack), Unlesbares NaN. Versteht 1,5 / 1.5 / ½ / 1½ / 1/2 / 1 1/2. */
export function liesMenge(text) {
  const t = String(text ?? '').trim().replace(/[¼½¾]/, (z) => ` ${BRUECHE[z]}`).trim();
  if (!t) return null;
  let summe = 0;
  for (const teil of t.split(/\s+/)) {
    const bruch = teil.match(/^(\d+)\/(\d+)$/);
    if (bruch) summe += Number(bruch[1]) / Number(bruch[2]);
    else if (/^\d*[.,]?\d+$/.test(teil)) summe += Number(teil.replace(',', '.'));
    else return NaN;
  }
  return summe > 0 && Number.isFinite(summe) ? summe : NaN;
}

/** Vorhandene Zutat zum Namen, auch in Einzahl oder Mehrzahl ("Zwiebel" findet "Zwiebeln"). */
export function findeZutat(name, zutaten) {
  const k = einfach(name);
  if (!k) return null;
  const paare = Object.entries(zutaten).map(([id, z]) => [id, einfach(z.name)]);
  const formen = (a, b) => ['n', 'en', 'e', 's', 'er'].some((endung) => a + endung === b);
  return (paare.find(([, n]) => n === k) ?? paare.find(([, n]) => formen(k, n) || formen(n, k)))?.[0] ?? null;
}

function neueKennung(name, zutaten) {
  const basis = einfach(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'zutat';
  let id = basis;
  for (let n = 2; Object.hasOwn(zutaten, id); n += 1) id = `${basis}-${n}`;
  return id;
}

/**
 * Macht aus den Formularzeilen [{ name, menge, einheit, abteilung, vorrat, hinweis }] eine Fassung.
 * zutaten: alle bekannten Zutaten, basis: nur die aus der Datei.
 */
export function baueFassung(zeilen, ernaehrung, zutaten, basis) {
  const bekannt = { ...zutaten };
  const liste = [];
  const neu = {};
  for (const [i, zeile] of zeilen.entries()) {
    const name = zeile.name.trim();
    const menge = liesMenge(zeile.menge);
    if (!name && menge === null) continue;
    if (!name) return { fehler: `In Zeile ${i + 1} fehlt der Name.` };
    if (Number.isNaN(menge)) return { fehler: `Die Menge bei ${name} ist keine Zahl.` };
    if (menge !== null && !zeile.einheit) return { fehler: `Wähle eine Einheit für ${name}.` };
    let id = findeZutat(name, bekannt);
    if (!id) {
      id = neueKennung(name, bekannt);
      bekannt[id] = {
        name: name.slice(0, 60),
        abteilung: ABTEILUNGEN.includes(zeile.abteilung) ? zeile.abteilung : 'Sonstiges',
        vorrat: !!zeile.vorrat,
      };
    }
    if (!Object.hasOwn(basis, id)) {
      const { name: n, abteilung, vorrat } = bekannt[id];
      neu[id] = { name: n, abteilung, vorrat: !!vorrat };
    }
    liste.push({
      zutat: id,
      ...(menge !== null && { menge, einheit: zeile.einheit }),
      ...(zeile.hinweis && { hinweis: zeile.hinweis }),
    });
  }
  if (!liste.length) return { fehler: 'Ein Gericht braucht mindestens eine Zutat.' };
  return { fassung: { ernaehrung, zutaten: liste, neu } };
}

/** Legt die gespeicherten Fassungen über die Rezepte aus der Datei. */
export function mitAnpassungen(rezepte, zutaten, angepasst) {
  const alle = { ...zutaten };
  for (const fassung of Object.values(angepasst)) {
    for (const [id, z] of Object.entries(fassung.neu ?? {})) {
      if (!Object.hasOwn(alle, id)) alle[id] = { ...z, farbe: FARBE[ABTEILUNGEN.indexOf(z.abteilung)] };
    }
  }
  const liste = rezepte.map((r) => {
    const f = Object.hasOwn(angepasst, r.id) ? angepasst[r.id] : null;
    if (!f || !f.zutaten.every((z) => Object.hasOwn(alle, z.zutat))) return r;
    return { ...r, zutaten: f.zutaten, ernaehrung: f.ernaehrung, angepasst: true };
  });
  return { rezepte: liste, zutaten: alle };
}

