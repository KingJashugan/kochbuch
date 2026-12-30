// Einzige Stelle, die mit Firebase spricht. Alles liegt in einem Dokument: haushalt/<Haushaltsschlüssel>.
// Es gibt keine Anmeldung; was erlaubt ist, steht in firestore.rules.
import { firebaseConfig } from './firebase-config.js';

/** Liefert null, wenn nicht verbunden werden soll. */
export async function verbinde({ schluessel, beiStand, beiFehler }) {
  if (!schluessel) return null;
  // Auf dem eigenen Rechner nie in die echten Daten schreiben, nur mit ?emulator in den Emulator.
  const zuhause = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (zuhause && !new URLSearchParams(location.search).has('emulator')) return null;

  const fb = await import('../vendor/firebase.js');
  const db = fb.initializeFirestore(fb.initializeApp(firebaseConfig), {
    localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
  });
  if (zuhause) fb.connectFirestoreEmulator(db, 'localhost', 8085);

  const dokument = fb.doc(db, 'haushalt', schluessel);
  let beende = () => {};
  const hoereZu = () => {
    beende();
    beende = fb.onSnapshot(dokument, { includeMetadataChanges: true }, (s) => {
      // Ein leerer Zwischenspeicher sagt nichts über den echten Stand aus.
      if (!s.exists() && s.metadata.fromCache) return;
      beiStand(s.data() ?? {}, { vomServer: !s.metadata.fromCache, unterwegs: s.metadata.hasPendingWrites });
    }, (fehler) => beiFehler(fehler.code));
  };

  return {
    hoereZu,
    /** Löst sich auf, sobald der Server bestätigt hat. Ohne Empfang wartet Firestore und holt es nach. */
    schreibe(aenderungen) {
      const daten = {};
      for (const { bereich, id, wert } of aenderungen) (daten[bereich] ??= {})[id] = wert ?? fb.deleteField();
      return fb.setDoc(dokument, daten, {
        mergeFields: aenderungen.map(({ bereich, id }) => new fb.FieldPath(bereich, id)),
      });
    },
  };
}
