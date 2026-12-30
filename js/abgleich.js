// Übersetzt zwischen dem Zustand der App und dem gemeinsamen Firestore-Dokument.
// Geschrieben werden immer nur einzelne Einträge (Bereich + Kennung). So können beide
// gleichzeitig abhaken, ohne dass ein Handy die Änderungen des anderen überschreibt.

const BEREICHE = ['verlauf', 'auswahl', 'gekauft', 'eigene', 'geloescht', 'angepasst'];
const LISTEN = new Set(['verlauf', 'eigene']);
const objekt = (w) => (w && typeof w === 'object' && !Array.isArray(w) ? w : {});

/** Zustand -> Dokument: Listen werden zu Karten mit der id als Schlüssel. */
export function zuKarten(zustand) {
  return Object.fromEntries(BEREICHE.map((b) => [b, LISTEN.has(b)
    ? Object.fromEntries(zustand[b].map(({ id, ...rest }) => [id, rest]))
    : zustand[b]]));
}

/** Dokument -> Zustand. Die ids beginnen mit der Zeit, deshalb bleibt die Reihenfolge erhalten. */
export function ausKarten(karten) {
  const k = objekt(karten);
  return Object.fromEntries(BEREICHE.map((b) => [b, LISTEN.has(b)
    ? Object.entries(objekt(k[b])).map(([id, wert]) => ({ id, ...objekt(wert) })).sort((x, y) => (x.id < y.id ? -1 : 1))
    : objekt(k[b])]));
}

export function gleich(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => Object.hasOwn(b, k) && gleich(a[k], b[k]));
}

export const gleicherZustand = (a, b) => gleich(zuKarten(a), zuKarten(b));

/** Liste der Einzeländerungen von alt nach neu. wert === undefined heißt: Eintrag entfernen. */
export function unterschied(alt, neu) {
  const [a, n] = [zuKarten(alt), zuKarten(neu)];
  return BEREICHE.flatMap((bereich) =>
    [...new Set([...Object.keys(a[bereich]), ...Object.keys(n[bereich])])]
      .filter((id) => !gleich(a[bereich][id], n[bereich][id]))
      .map((id) => ({ bereich, id, wert: n[bereich][id] })));
}

export function wendeAn(zustand, aenderungen) {
  const k = zuKarten(zustand);
  for (const { bereich, id, wert } of aenderungen) {
    k[bereich] = { ...k[bereich] };
    if (wert === undefined) delete k[bereich][id];
    else k[bereich][id] = wert;
  }
  return ausKarten(k);
}

/** Was beim ersten Verbinden vom Gerät dazukommt. Bei Überschneidungen gilt der gemeinsame Stand. */
export function vereine(gemeinsam, lokal) {
  const g = zuKarten(gemeinsam);
  const schonGekocht = new Set(gemeinsam.verlauf.map((v) => `${v.rezept} ${v.datum}`));
  return unterschied(ausKarten({}), lokal).filter(({ bereich, id, wert }) =>
    !Object.hasOwn(g[bereich], id) && !(bereich === 'verlauf' && schonGekocht.has(`${wert.rezept} ${wert.datum}`)));
}
