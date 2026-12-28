// Kopie im Browser. "lokal" gilt, bis Firebase erreichbar ist, "gemeinsam" ist der letzte bekannte Stand aus Firestore,
// damit die App sofort etwas zeigt.
import { bereinige } from './zustand.js';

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

/** Meldet Änderungen am lokalen Stand aus einem anderen Tab. */
export const beiAenderung = (rueckruf) =>
  addEventListener('storage', (e) => { if (e.key === SCHLUESSEL.lokal) rueckruf(); });
