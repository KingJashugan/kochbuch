// Sicherungsdatei: Die Daten liegen nur auf diesem Gerät. Gesichert wird, was sich nicht leicht neu
// eintippen lässt: Verlauf, Rezeptanpassungen und gelöschte Gerichte, nicht die Einkaufsliste.
import { vereine } from './abgleich.js';
import { LEER, bereinige } from './zustand.js';

export const anzahl = (s) => s.verlauf.length + Object.keys(s.angepasst).length + Object.keys(s.geloescht).length;

const dauerhaft = ({ verlauf, angepasst, geloescht }) => ({ verlauf, angepasst, geloescht });

export const alsDatei = (zustand, datum) => JSON.stringify({ app: 'kochbuch', datum, ...dauerhaft(zustand) });

/** Liefert null, wenn der Text keine Sicherung ist. Der Inhalt wird wie jede fremde Eingabe geprüft. */
export function liesDatei(text) {
  try {
    const roh = JSON.parse(text);
    return roh?.app === 'kochbuch' ? dauerhaft(bereinige(roh)) : null;
  } catch {
    return null;
  }
}

/** Änderungen, die Fehlendes ergänzen. Was schon da ist, bleibt, wie es ist. */
export const ergaenzung = (zustand, sicherung) => vereine(zustand, { ...LEER, ...sicherung });
