import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, browserLocalPersistence, setPersistence, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

/**
 * Inizializzazione Firebase, isolata in infrastructure.
 *
 * La configurazione arriva dalle variabili d'ambiente VITE_FIREBASE_*
 * (vedi .env.example). Finché non sono impostate, l'app gira con i
 * repository mock e questo modulo non viene mai chiamato dalle feature:
 * solo l'adapter Firestore (da aggiungere) lo importerà.
 */

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
);

let app: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured) {
    throw new Error(
      'Firebase non configurato: imposta le variabili VITE_FIREBASE_* (vedi .env.example).',
    );
  }
  app ??= initializeApp(firebaseConfig);
  return app;
}

export async function getFirebaseAuth(): Promise<Auth> {
  const auth = getAuth(getFirebaseApp());
  // Sessione persistente sul dispositivo: niente login a ogni apertura PWA.
  await setPersistence(auth, browserLocalPersistence);
  return auth;
}

export function getFirebaseDb(): Firestore {
  return getFirestore(getFirebaseApp());
}

export function getFirebaseStorage(): FirebaseStorage {
  return getStorage(getFirebaseApp());
}
