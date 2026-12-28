// Einzige Stelle, an der gespeichert wird. In Stufe 2 tritt hier Firestore an die Stelle von localStorage.
import { bereinige } from './zustand.js';

const SCHLUESSEL = 'kochbuch-v1';

export function laden() {
  try {
    return bereinige(JSON.parse(localStorage.getItem(SCHLUESSEL)));
  } catch {
    return bereinige(null);
  }
}

/** Liefert false, wenn der Browser das Speichern verweigert. */
export function speichern(zustand) {
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand));
    return true;
  } catch {
    return false;
  }
}

/** Meldet Änderungen aus einem anderen Tab. */
export const beiAenderung = (rueckruf) =>
  addEventListener('storage', (e) => { if (e.key === SCHLUESSEL || e.key === null) rueckruf(laden()); });
