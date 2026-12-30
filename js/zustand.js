// Alles, was sich im Alltag ändert. Jede Funktion gibt einen neuen Zustand zurück,
// dadurch lässt sich jeder Schritt rückgängig machen und später mit Firestore abgleichen.
import { istDatum } from './datum.js';
import { ABTEILUNGEN, ERNAEHRUNG } from './rezepte.js';
import { EINHEITEN, addiere, alsBedarf, deckt, mengenText, ziehAb } from './mengen.js';

export const LEER = Object.freeze({
  verlauf: [],   // [{ id, rezept, datum, name }]      name bleibt lesbar, wenn das Gericht wegfällt
  auswahl: {},   // { rezeptId: { portionen, seit } }  Gerichte auf der Einkaufsliste
  gekauft: {},   // { zutatId: { Größenart: Menge } }  was beim Abhaken gebraucht wurde
  eigene: [],    // [{ id, text, erledigt }]           freie Einträge
  geloescht: {}, // { rezeptId: datum }                in der App gelöschte Gerichte
  angepasst: {}, // { rezeptId: Fassung }              in der App geänderte Zutaten, siehe anpassen.js
});

const objekt = (w) => (w && typeof w === 'object' && !Array.isArray(w) ? w : {});
const istKennung = (t) => typeof t === 'string' && /^[a-z0-9-]{1,80}$/.test(t);
const istText = (t, laenge = 200) => typeof t === 'string' && t.length <= laenge;
const istTag = (t) => typeof t === 'string' && istDatum(t);
const nurGueltige = (w, pruefe) => Object.fromEntries(Object.entries(objekt(w)).filter(([k, v]) => istKennung(k) && pruefe(v)));

const istZeile = (z) => istKennung(z?.zutat)
  && (z.menge == null || (Number.isFinite(z.menge) && z.menge > 0 && EINHEITEN.includes(z.einheit)))
  && (z.hinweis == null || istText(z.hinweis));
const istZutat = (z) => istText(z?.name, 60) && z.name.trim() !== '' && ABTEILUNGEN.includes(z.abteilung)
  && typeof z.vorrat === 'boolean';
const istFassung = (f) => ERNAEHRUNG.includes(f?.ernaehrung) && Array.isArray(f.zutaten) && f.zutaten.length > 0
  && f.zutaten.length <= 60 && f.zutaten.every(istZeile)
  && Object.entries(objekt(f.neu)).every(([id, z]) => istKennung(id) && istZutat(z));

/**
 * Die Datenbank ist öffentlich beschreibbar. Alles, was nicht genau die erwartete Form hat,
 * wird verworfen, bevor es gerechnet oder angezeigt wird.
 */
export function bereinige(roh) {
  const r = objekt(roh);
  const liste = (w, pruefe) => (Array.isArray(w) ? w.filter((e) => istKennung(e?.id) && pruefe(e)) : []);
  return {
    verlauf: liste(r.verlauf, (v) => istKennung(v.rezept) && istTag(v.datum) && (v.name == null || istText(v.name))),
    auswahl: nurGueltige(r.auswahl, (a) => Number.isInteger(a?.portionen) && a.portionen >= 1 && a.portionen <= 20 && istTag(a.seit)),
    gekauft: nurGueltige(r.gekauft, (g) => Object.values(objekt(g)).every(Number.isFinite)),
    eigene: liste(r.eigene, (e) => istText(e.text) && typeof e.erledigt === 'boolean'),
    geloescht: nurGueltige(r.geloescht, istTag),
    angepasst: nurGueltige(r.angepasst, istFassung),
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

export const passeAn = (z, rezept, fassung) => ({ ...z, angepasst: { ...z.angepasst, [rezept]: fassung } });
export const setzeZurueck = (z, rezept) => ({ ...z, angepasst: ohne(z.angepasst, rezept) });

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
