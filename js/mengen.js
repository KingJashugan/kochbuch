// Mengen werden nach Größenart getrennt gerechnet. Addiert wird nur innerhalb einer Art:
// 200 g + 0,3 kg = 500 g, aber "2 Stück" und "300 g" bleiben nebeneinander stehen.

const UMRECHNUNG = {
  g: ['masse', 1], kg: ['masse', 1000],
  ml: ['volumen', 1], l: ['volumen', 1000],
  TL: ['loeffel', 1], EL: ['loeffel', 3],
};

// Zählbare Einheiten: jeweils eine eigene Größenart, [Einzahl, Mehrzahl]
const ZAEHLBAR = {
  Stück: ['Stück', 'Stück'], Dose: ['Dose', 'Dosen'], Glas: ['Glas', 'Gläser'],
  Packung: ['Packung', 'Packungen'], Becher: ['Becher', 'Becher'], Bund: ['Bund', 'Bund'],
  Zehe: ['Zehe', 'Zehen'], Scheibe: ['Scheibe', 'Scheiben'], Prise: ['Prise', 'Prisen'],
  Handvoll: ['Handvoll', 'Handvoll'], Blatt: ['Blatt', 'Blätter'],
};

export const EINHEITEN = [...Object.keys(UMRECHNUNG), ...Object.keys(ZAEHLBAR)];
const REIHENFOLGE = ['masse', 'volumen', ...Object.keys(ZAEHLBAR), 'loeffel', 'etwas'];
const EPS = 1e-6;

/** Eine Zutatenzeile als { Größenart: Zahl }. Ohne Menge zählt sie als "etwas". */
export function alsBedarf({ menge, einheit }, faktor = 1) {
  if (menge == null) return { etwas: 1 };
  const [art, mal] = UMRECHNUNG[einheit] ?? [einheit, 1];
  return { [art]: menge * mal * faktor };
}

export function addiere(a, b) {
  const summe = { ...a };
  for (const [art, wert] of Object.entries(b)) summe[art] = (summe[art] ?? 0) + wert;
  return summe;
}

/** a minus b, nie unter null. Aufgebrauchte Größenarten fallen weg. */
export function ziehAb(a, b) {
  const rest = {};
  for (const [art, wert] of Object.entries(a)) {
    const uebrig = wert - (b[art] ?? 0);
    if (uebrig > EPS) rest[art] = uebrig;
  }
  return rest;
}

export const deckt = (vorhanden, bedarf) =>
  Object.entries(bedarf).every(([art, wert]) => (vorhanden?.[art] ?? 0) + EPS >= wert);

const BRUCH = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

export function zahl(wert) {
  const gerundet = Math.round(wert * 100) / 100;
  const ganz = Math.floor(gerundet);
  const bruch = BRUCH[Math.round((gerundet - ganz) * 100) / 100];
  if (bruch) return ganz ? `${ganz}${bruch}` : bruch;
  return gerundet.toLocaleString('de-DE', { maximumFractionDigits: 2 });
}

function loeffel(wert) {
  const tl = Math.max(0.5, Math.round(wert * 2) / 2);
  const el = Math.floor(tl / 3);
  const rest = tl - el * 3;
  if (rest === 1.5) return `${zahl(el + 0.5)} EL`;
  return [el && `${el} EL`, rest && `${zahl(rest)} TL`].filter(Boolean).join(' + ');
}

function einText(art, wert, einkauf) {
  if (art === 'etwas') return 'etwas';
  if (art === 'loeffel') return loeffel(wert);
  if (art === 'masse' || art === 'volumen') {
    const [klein, gross] = art === 'masse' ? ['g', 'kg'] : ['ml', 'l'];
    const rund = wert < 10 ? Math.round(wert * 10) / 10 : Math.round(wert);
    return rund >= 1000
      ? `${(rund / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} ${gross}`
      : `${rund.toLocaleString('de-DE')} ${klein}`;
  }
  // Halbe Dosen kann man nicht kaufen: beim Einkauf immer aufrunden.
  const n = einkauf ? Math.ceil(wert - EPS) : wert;
  const [einzahl, mehrzahl] = ZAEHLBAR[art] ?? [art, art];
  return `${zahl(n)} ${n > 1 ? mehrzahl : einzahl}`;
}

export function mengenText(bedarf, { einkauf = false } = {}) {
  const arten = Object.keys(bedarf).sort((a, b) => REIHENFOLGE.indexOf(a) - REIHENFOLGE.indexOf(b));
  const echte = arten.filter((a) => a !== 'etwas');
  return (echte.length ? echte : arten).map((a) => einText(a, bedarf[a], einkauf)).join(' + ');
}
