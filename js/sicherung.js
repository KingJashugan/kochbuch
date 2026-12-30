// Sicherungen gegen Löschen oder Verfälschen des gemeinsamen Stands. Jedes Gerät behält selbst
// einen Stand je Tag. Gesichert wird, was sich nicht leicht neu eintippen lässt.
import { unterschied } from './abgleich.js';

export const TAGE = 14;
const DAUERHAFT = ['verlauf', 'angepasst', 'geloescht'];
export const anzahl = (s) => s.verlauf.length + Object.keys(s.angepasst).length + Object.keys(s.geloescht).length;

export const auszug = (zustand, datum) =>
  ({ datum, ...Object.fromEntries(DAUERHAFT.map((b) => [b, zustand[b]])) });

/**
 * Höchstens ein Stand je Tag, der neueste zuerst. Verliert der Stand auf einen Schlag mehr als
 * zwei Einträge, bleibt die frühere Sicherung des Tages stehen.
 */
export function merke(liste, zustand, datum) {
  const neu = auszug(zustand, datum);
  if (!anzahl(neu)) return liste;
  const alt = liste.find((s) => s.datum === datum);
  if (alt && anzahl(neu) < anzahl(alt) - 2) return liste;
  return [neu, ...liste.filter((s) => s.datum !== datum)]
    .sort((a, b) => (a.datum < b.datum ? 1 : -1)).slice(0, TAGE);
}

/** Holt Fehlendes und Verändertes zurück. Was seitdem dazukam, bleibt. */
export function rueckholung(zustand, sicherung) {
  const leer = { auswahl: {}, gekauft: {}, eigene: [] };
  const ziel = { ...leer, verlauf: sicherung.verlauf, angepasst: sicherung.angepasst, geloescht: sicherung.geloescht };
  const jetzt = { ...leer, verlauf: zustand.verlauf, angepasst: zustand.angepasst, geloescht: zustand.geloescht };
  return unterschied(jetzt, ziel).filter((a) => a.wert !== undefined);
}
