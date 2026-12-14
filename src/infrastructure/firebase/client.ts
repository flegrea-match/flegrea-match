import { initializeApp, type FirebaseApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, setPersistence, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

/**
 * Inizializzazione Firebase, isolata in infrastructure.
 * La configurazione web arriva dalle variabili VITE_FIREBASE_*.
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
let authPromise: Promise<Auth> | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase non è configurato. Contatta l’amministratore dell’app.');
  }
  app ??= initializeApp(firebaseConfig);
  return app;
}

export function getFirebaseAuth(): Promise<Auth> {
  authPromise ??= (async () => {
    const auth = getAuth(getFirebaseApp());
    await setPersistence(auth, browserLocalPersistence);
    return auth;
  })();
  return authPromise;
}

export function getFirebaseDb(): Firestore {
  return getFirestore(getFirebaseApp());
}
