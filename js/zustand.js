// Alles, was sich im Alltag ändert. Jede Funktion gibt einen neuen Zustand zurück,
// dadurch lässt sich jeder Schritt rückgängig machen und später mit Firestore abgleichen.
import { ABTEILUNGEN } from './rezepte.js';
import { addiere, alsBedarf, deckt, mengenText, ziehAb } from './mengen.js';

export const LEER = Object.freeze({
  verlauf: [],   // [{ id, rezept, datum, name }]      name bleibt lesbar, wenn das Gericht wegfällt
  auswahl: {},   // { rezeptId: { portionen, seit } }  Gerichte auf der Einkaufsliste
  gekauft: {},   // { zutatId: { Größenart: Menge } }  was beim Abhaken gebraucht wurde
  eigene: [],    // [{ id, text, erledigt }]           freie Einträge
  geloescht: {}, // { rezeptId: datum }                in der App gelöschte Gerichte
});

export function bereinige(roh) {
  const objekt = (w) => (w && typeof w === 'object' && !Array.isArray(w) ? w : {});
  const liste = (w) => (Array.isArray(w) ? w : []);
  const r = objekt(roh);
  return {
    verlauf: liste(r.verlauf), auswahl: objekt(r.auswahl), gekauft: objekt(r.gekauft),
    eigene: liste(r.eigene), geloescht: objekt(r.geloescht),
  };
}

const ohne = (objekt, schluessel) => {
  const { [schluessel]: _, ...rest } = objekt;
  return rest;
};

export const setzePortionen = (z, rezept, portionen, heute) => ({
  ...z,
  auswahl: { ...z.auswahl, [rezept]: { portionen, seit: z.auswahl[rezept]?.seit ?? heute } },
});

export const nimmVonListe = (z, rezept) => ({ ...z, auswahl: ohne(z.auswahl, rezept) });

/**
 * Das Rezeptbuch liegt als Datei auf GitHub und kann von der App aus nicht geändert werden.
 * Löschen heißt deshalb: ausblenden und von der Einkaufsliste nehmen. Der Verlauf bleibt.
 */
export const loescheRezept = (z, rezept, heute) =>
  ({ ...nimmVonListe(z, rezept), geloescht: { ...z.geloescht, [rezept]: heute } });
export const stelleWiederHer = (z, rezept) => ({ ...z, geloescht: ohne(z.geloescht, rezept) });

/** Ein nach dem Löschen neu hinzugefügtes Gericht ist wieder sichtbar. */
export const istGeloescht = (z, rezept) =>
  Object.hasOwn(z.geloescht, rezept.id) && !(rezept.hinzugefuegt > z.geloescht[rezept.id]);

export function bedarfVon(rezept, portionen) {
  const bedarf = {};
  for (const zeile of rezept.zutaten) {
    bedarf[zeile.zutat] = addiere(bedarf[zeile.zutat] ?? {}, alsBedarf(zeile, portionen / rezept.portionen));
  }
  return bedarf;
}

/**
 * Trägt ein Gericht als gekocht ein. Stand es auf der Einkaufsliste, verschwindet es dort,
 * und seine Zutaten gelten als verbraucht: Das nächste Gericht mit Zwiebeln braucht wieder neue.
 */
export function gekocht(z, rezept, datum, id) {
  if (z.verlauf.some((v) => v.rezept === rezept.id && v.datum === datum)) return z;
  const neu = { ...z, verlauf: [...z.verlauf, { id, rezept: rezept.id, datum, name: rezept.name }] };
  const geplant = z.auswahl[rezept.id];
  if (!geplant || datum < geplant.seit) return neu; // Nachtrag aus der Zeit vor der Planung
  const gekauft = { ...z.gekauft };
  for (const [zutat, bedarf] of Object.entries(bedarfVon(rezept, geplant.portionen))) {
    if (!gekauft[zutat]) continue;
    gekauft[zutat] = ziehAb(gekauft[zutat], bedarf);
    if (!Object.keys(gekauft[zutat]).length) delete gekauft[zutat];
  }
  return { ...neu, gekauft, auswahl: ohne(z.auswahl, rezept.id) };
}

export const loescheVerlauf = (z, id) => ({ ...z, verlauf: z.verlauf.filter((v) => v.id !== id) });

/** Die Einkaufsliste wird immer aus den Gerichten berechnet, nie einzeln gespeichert. */
export function einkaufsliste(z, rezepte, zutaten) {
  const bedarf = {};
  const fuer = {};
  for (const r of rezepte) {
    const geplant = z.auswahl[r.id];
    if (!geplant) continue;
    for (const [zutat, menge] of Object.entries(bedarfVon(r, geplant.portionen))) {
      bedarf[zutat] = addiere(bedarf[zutat] ?? {}, menge);
      (fuer[zutat] ??= []).push(r.name);
    }
  }
  return Object.entries(bedarf)
    .map(([id, menge]) => ({
      id, name: zutaten[id].name, abteilung: zutaten[id].abteilung, vorrat: !!zutaten[id].vorrat,
      bedarf: menge, text: mengenText(menge, { einkauf: true }), fuer: fuer[id],
      erledigt: deckt(z.gekauft[id], menge),
    }))
    .sort((a, b) =>
      ABTEILUNGEN.indexOf(a.abteilung) - ABTEILUNGEN.indexOf(b.abteilung) || a.name.localeCompare(b.name, 'de'));
}

export const BASICS = 'Basics: noch da?';

/** Überschriften in Laufreihenfolge; Basics stehen gesammelt am Ende. */
export function gruppiere(liste) {
  const gruppen = ABTEILUNGEN
    .map((titel) => ({ titel, eintraege: liste.filter((e) => !e.vorrat && e.abteilung === titel) }));
  gruppen.push({ titel: BASICS, eintraege: liste.filter((e) => e.vorrat) });
  return gruppen.filter((g) => g.eintraege.length);
}

export const hakeAb = (z, eintrag) => ({
  ...z,
  gekauft: eintrag.erledigt ? ohne(z.gekauft, eintrag.id) : { ...z.gekauft, [eintrag.id]: eintrag.bedarf },
});

export const ergaenze = (z, text, id) =>
  (text.trim() ? { ...z, eigene: [...z.eigene, { id, text: text.trim(), erledigt: false }] } : z);
export const hakeEigenenAb = (z, id) =>
  ({ ...z, eigene: z.eigene.map((e) => (e.id === id ? { ...e, erledigt: !e.erledigt } : e)) });
export const loescheEigenen = (z, id) => ({ ...z, eigene: z.eigene.filter((e) => e.id !== id) });
export const leereListe = (z) => ({ ...z, auswahl: {}, gekauft: {}, eigene: [] });

/** Text für Teilen und Kopieren: nur, was noch offen ist. */
export function exportText(z, rezepte, zutaten) {
  const offen = einkaufsliste(z, rezepte, zutaten).filter((e) => !e.erledigt);
  const eigene = z.eigene.filter((e) => !e.erledigt);
  if (!offen.length && !eigene.length) return '';
  const gerichte = rezepte.filter((r) => z.auswahl[r.id])
    .map((r) => `${r.name} (${z.auswahl[r.id].portionen} P.)`);
  const bloecke = gruppiere(offen)
    .map((g) => [g.titel, ...g.eintraege.map((e) => `- ${e.name}: ${e.text}`)].join('\n'));
  if (eigene.length) {
    const vorrat = offen.some((e) => e.vorrat) ? bloecke.pop() : null;
    bloecke.push(['Außerdem', ...eigene.map((e) => `- ${e.text}`)].join('\n'));
    if (vorrat) bloecke.push(vorrat);
  }
  return ['Einkaufsliste' + (gerichte.length ? `\nFür: ${gerichte.join(', ')}` : ''), ...bloecke].join('\n\n');
}
