import { initializeApp, type FirebaseApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, setPersistence, type Auth } from 'firebase/auth';
import {
  enableNetwork,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';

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
let db: Firestore | null = null;
let networkResumeInstalled = false;
let networkResumeInFlight: Promise<void> | null = null;
let lastNetworkResumeAt = 0;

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
  // Singleton esplicito: initializeFirestore va chiamato una sola volta
  // e prima di qualsiasi altra operazione Firestore.
  // experimentalAutoDetectLongPolling lascia provare prima il normale
  // WebChannel streaming; se nella PWA standalone iOS il canale resta
  // appeso (proxy/rete/sospensione del processo), Firestore passa da
  // solo al long-polling invece di aspettare timeout molto lunghi.
  db ??= initializeFirestore(getFirebaseApp(), {
    experimentalAutoDetectLongPolling: true,
  });
  return db;
}

/**
 * Riattiva la rete Firestore quando la PWA torna in primo piano o la
 * connessione torna online. Su iOS il processo standalone viene
 * sospeso in background e il canale realtime può restare zombie:
 * enableNetwork forza la riconnessione dei listener già esistenti,
 * senza ricrearli. Focus/visibility/online arrivano spesso in raffica
 * allo stesso ritorno in app, quindi le chiamate vengono coalescite.
 */
export function setupFirestoreNetworkResume(): void {
  if (networkResumeInstalled || typeof window === 'undefined') return;
  networkResumeInstalled = true;

  const resume = () => {
    // Se Firestore non è ancora stato inizializzato (schermata login),
    // non crearlo solo per questo: alla prima query partirà già online.
    if (!db || networkResumeInFlight) return;
    const now = Date.now();
    if (now - lastNetworkResumeAt < 2_000) return;
    lastNetworkResumeAt = now;
    networkResumeInFlight = enableNetwork(db)
      .catch(() => undefined)
      .finally(() => {
        networkResumeInFlight = null;
      });
  };

  window.addEventListener('online', resume);
  window.addEventListener('focus', resume);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resume();
  });
}
