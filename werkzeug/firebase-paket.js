// Nur die Teile von Firebase, die die App braucht. "npm install && npm run firebase-paket" erzeugt vendor/firebase.js.
export { initializeApp } from 'firebase/app';
export {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  doc, onSnapshot, setDoc, deleteField, FieldPath,
} from 'firebase/firestore';
