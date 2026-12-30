// Speicher im Browser, die einzige Ablage der App. "gemeinsam" ist nur noch ein Rest aus der Zeit mit Datenbank.
import { bereinige } from './zustand.js';
import { istDatum } from './datum.js';

const SCHLUESSEL = { lokal: 'kochbuch-v1', gemeinsam: 'kochbuch-gemeinsam-v1' };

export function hat(art) {
  try {
    return localStorage.getItem(SCHLUESSEL[art]) !== null;
  } catch {
    return false;
  }
}

export function laden(art) {
  try {
    return bereinige(JSON.parse(localStorage.getItem(SCHLUESSEL[art])));
  } catch {
    return bereinige(null);
  }
}

/** Liefert false, wenn der Browser das Speichern verweigert. */
export function speichern(art, zustand) {
  try {
    localStorage.setItem(SCHLUESSEL[art], JSON.stringify(zustand));
    return true;
  } catch {
    return false;
  }
}

export function vergiss(art) {
  try {
    localStorage.removeItem(SCHLUESSEL[art]);
  } catch { /* nichts gespeichert, nichts zu löschen */ }
}

const GESICHERT = 'kochbuch-gesichert-v1';

export function letzteSicherung() {
  try {
    const datum = localStorage.getItem(GESICHERT);
    return datum && istDatum(datum) ? datum : null;
  } catch {
    return null;
  }
}

export function merkeSicherung(datum) {
  try {
    localStorage.setItem(GESICHERT, datum);
  } catch { /* dann zeigt die App weiter "noch nie gesichert" */ }
}

/** Entfernt, was nur für die Datenbank gebraucht wurde, vor allem den Haushaltsschlüssel. */
export function raeumeAuf() {
  try {
    for (const alt of ['kochbuch-haushalt-v1', 'kochbuch-sicherungen-v1']) localStorage.removeItem(alt);
  } catch { /* nichts gespeichert */ }
}

/** Meldet Änderungen am Stand aus einem anderen Tab. */
export const beiAenderung = (rueckruf) =>
  addEventListener('storage', (e) => { if (e.key === SCHLUESSEL.lokal) rueckruf(); });
