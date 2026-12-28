// Einzige Stelle, die mit Firebase spricht. Alles liegt in einem Dokument: haushalt/stand.
import { firebaseConfig } from './firebase-config.js';

export async function verbinde({ beiAnmeldung, beiStand, beiFehler }) {
  const fb = await import('../vendor/firebase.js');
  const app = fb.initializeApp(firebaseConfig);
  const auth = fb.initializeAuth(app, {
    persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence],
    popupRedirectResolver: fb.browserPopupRedirectResolver,
  });
  auth.languageCode = 'de';
  const db = fb.initializeFirestore(app, {
    localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
  });

  // Nur für Tests auf dem eigenen Rechner: ?emulator=adresse@example.com meldet dort diese Adresse an.
  const testNutzer = location.hostname === 'localhost' && new URLSearchParams(location.search).get('emulator');
  if (testNutzer) {
    fb.connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
    fb.connectFirestoreEmulator(db, 'localhost', 8085);
  }

  const dokument = fb.doc(db, 'haushalt', 'stand');
  let beende = () => {};
  const hoereZu = () => {
    beende();
    beende = fb.onSnapshot(dokument, { includeMetadataChanges: true }, (s) => {
      // Ein leerer Zwischenspeicher sagt nichts über den echten Stand aus.
      if (!s.exists() && s.metadata.fromCache) return;
      beiStand(s.data() ?? {}, { vomServer: !s.metadata.fromCache, unterwegs: s.metadata.hasPendingWrites });
    }, (fehler) => beiFehler(fehler.code));
  };

  fb.onAuthStateChanged(auth, (nutzer) => {
    beende();
    beiAnmeldung(nutzer && { email: nutzer.email });
    if (nutzer) hoereZu();
  });

  return {
    hoereZu,
    async anmelden() {
      if (testNutzer) {
        const ausweis = JSON.stringify({ sub: testNutzer, email: testNutzer, email_verified: true });
        await fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(ausweis));
        return;
      }
      const google = new fb.GoogleAuthProvider();
      google.setCustomParameters({ prompt: 'select_account' });
      await fb.signInWithPopup(auth, google);
    },
    /** Wartet offene Übertragungen ab und löscht danach die Kopie auf diesem Gerät. */
    async abmelden({ warten }) {
      if (warten) await fb.waitForPendingWrites(db);
      beende();
      await fb.signOut(auth);
      await fb.terminate(db);
      await fb.clearIndexedDbPersistence(db).catch(() => {}); // scheitert, wenn ein zweiter Tab offen ist
    },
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
