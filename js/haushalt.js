// Der Haushaltsschlüssel ist der Name des gemeinsamen Dokuments. Er steht nur auf euren Handys und in den
// Firestore-Regeln, nie in diesem Repository. Ohne ihn lässt sich der Stand weder lesen noch ändern.

const ZEICHEN = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 Zeichen ohne die Verwechsler l, o, 0, 1
const FORM = /^h[a-km-np-z2-9]{26}$/;

export const istSchluessel = (t) => typeof t === 'string' && FORM.test(t);

/** 26 zufällige Zeichen zu je 5 Bit: 130 Bit, nicht zu erraten. */
export function neuerSchluessel() {
  return `h${[...crypto.getRandomValues(new Uint8Array(26))].map((b) => ZEICHEN[b % 32]).join('')}`;
}

/** Nimmt den ganzen Link oder nur den Schlüssel, auch mit Leerzeichen und Text drumherum. */
export function liesSchluessel(text) {
  const t = String(text ?? '').trim();
  const kandidat = t.match(/haushalt=([a-z0-9]+)/)?.[1] ?? t;
  return istSchluessel(kandidat) ? kandidat : null;
}

export const regelText = (schluessel) => `rules_version = '2';

// Zugriff gibt es nur auf das Dokument eures Haushalts. Alles andere ist gesperrt.
service cloud.firestore {
  match /databases/{database}/documents {
    match /haushalt/${schluessel} {
      allow get: if true;
      allow create, update: if gueltig(request.resource.data);
    }

    function gueltig(d) {
      return d.keys().hasOnly(['verlauf', 'auswahl', 'gekauft', 'eigene', 'geloescht', 'angepasst',
          'bewertung', 'notizen', 'abstimmung'])
        && karte(d, 'verlauf', 5000) && karte(d, 'auswahl', 100) && karte(d, 'gekauft', 500)
        && karte(d, 'eigene', 200) && karte(d, 'geloescht', 1000) && karte(d, 'angepasst', 500)
        && karte(d, 'bewertung', 1000) && karte(d, 'notizen', 1000) && karte(d, 'abstimmung', 100);
    }
    function karte(d, feld, hoechstens) {
      return d.get(feld, {}) is map && d.get(feld, {}).size() <= hoechstens;
    }
  }
}
`;
