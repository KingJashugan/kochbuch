// Kopie im Browser. "lokal" gilt, bis Firebase erreichbar ist, "gemeinsam" ist der letzte bekannte Stand aus Firestore,
// damit die App sofort etwas zeigt.
import { bereinige } from './zustand.js';
import { istDatum } from './datum.js';
import { istSchluessel } from './haushalt.js';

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

const HAUSHALT = 'kochbuch-haushalt-v1';

export function haushalt() {
  try {
    const wert = localStorage.getItem(HAUSHALT);
    return istSchluessel(wert) ? wert : null;
  } catch {
    return null;
  }
}

/** Ohne Wert wird der Schlüssel von diesem Gerät entfernt. Liefert false, wenn nichts gespeichert werden darf. */
export function setzeHaushalt(schluessel) {
  try {
    if (schluessel) localStorage.setItem(HAUSHALT, schluessel);
    else localStorage.removeItem(HAUSHALT);
    return true;
  } catch {
    return false;
  }
}

const SICHERUNGEN = 'kochbuch-sicherungen-v1';

export function ladeSicherungen() {
  try {
    return JSON.parse(localStorage.getItem(SICHERUNGEN))
      .filter((s) => typeof s?.datum === 'string' && istDatum(s.datum))
      .map((s) => ({ datum: s.datum, ...bereinige(s) }));
  } catch {
    return [];
  }
}

export function speichereSicherungen(liste) {
  try {
    localStorage.setItem(SICHERUNGEN, JSON.stringify(liste));
  } catch { /* voller Speicher: dann eben ohne neue Sicherung */ }
}

/** Meldet Änderungen am lokalen Stand aus einem anderen Tab. */
export const beiAenderung = (rueckruf) =>
  addEventListener('storage', (e) => { if (e.key === SCHLUESSEL.lokal) rueckruf(); });
