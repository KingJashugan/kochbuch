// Nur die Teile von Firebase, die die App braucht. "npm install && npm run firebase-paket" erzeugt vendor/firebase.js.
export { initializeApp } from 'firebase/app';
export {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, browserPopupRedirectResolver,
  GoogleAuthProvider, signInWithPopup, signInWithCredential, signOut, onAuthStateChanged, connectAuthEmulator,
} from 'firebase/auth';
export {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  doc, onSnapshot, setDoc, deleteField, FieldPath, waitForPendingWrites, terminate, clearIndexedDbPersistence,
} from 'firebase/firestore';
