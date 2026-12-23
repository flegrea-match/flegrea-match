import { deleteDoc, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { PushStatus } from '../../domain/push';
import { TEST_ACCOUNT_READ_ONLY_MESSAGE, isTestAccountEmail } from '../../domain/testAccount';
import { getFirebaseAuth, getFirebaseDb } from '../firebase/client';
import type { PushNotifyResult, PushRepository } from '../repositories/ports';
import { encryptPushSubscriptionJson } from './subscriptionEncryption';

/**
 * Web Push standard (VAPID), senza Firebase Cloud Messaging/Blaze.
 * La subscription contiene endpoint e chiavi del dispositivo: prima di
 * salvarla su Firestore viene cifrata in modo ibrido (AES-GCM con
 * chiave casuale, a sua volta cifrata con la chiave pubblica RSA del
 * server), così in database resta solo ciphertext.
 */

const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
const encryptionPublicKey = import.meta.env.VITE_PUSH_ENCRYPTION_PUBLIC_KEY as
  | string
  | undefined;

function isIos(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  return window.matchMedia('(display-mode: standalone)').matches || iosStandalone === true;
}

function hasPushApis(): boolean {
  return (
    window.isSecureContext &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function encryptSubscription(subscription: PushSubscription): Promise<string> {
  if (!encryptionPublicKey) throw new Error('Chiave pubblica notifiche non configurata.');
  // Cifratura ibrida v2: RSA-OAEP da sola non può cifrare l'intero
  // JSON della subscription (limite 190 byte con chiave 2048/SHA-256).
  return encryptPushSubscriptionJson(
    JSON.stringify(subscription.toJSON()),
    encryptionPublicKey,
  );
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  if (!import.meta.env.PROD) return null;
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

async function getCurrentSubscription(): Promise<PushSubscription | null> {
  const registration = await getRegistration();
  return registration ? registration.pushManager.getSubscription() : null;
}

async function currentUserIsTestAccount(): Promise<boolean> {
  const auth = await getFirebaseAuth();
  return isTestAccountEmail(auth.currentUser?.email);
}

async function saveSubscription(uid: string, subscription: PushSubscription): Promise<void> {
  if (await currentUserIsTestAccount()) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
  const [documentId, ciphertext] = await Promise.all([
    sha256Hex(subscription.endpoint),
    encryptSubscription(subscription),
  ]);
  const db = getFirebaseDb();
  const ref = doc(db, 'pushSubscriptions', documentId);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref);
    transaction.set(ref, {
      uid,
      ciphertext,
      userAgent: navigator.userAgent.slice(0, 180),
      createdAt:
        snapshot.exists() && snapshot.data().createdAt
          ? snapshot.data().createdAt
          : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

async function removeSavedSubscription(subscription: PushSubscription): Promise<void> {
  const documentId = await sha256Hex(subscription.endpoint);
  await deleteDoc(doc(getFirebaseDb(), 'pushSubscriptions', documentId));
}

export function createPushRepository(): PushRepository {
  return {
    async getStatus(uid?: string): Promise<PushStatus> {
      if (isIos() && !isStandalone()) return 'needs-install';
      if (!hasPushApis() || !vapidPublicKey || !encryptionPublicKey) return 'unsupported';
      if (Notification.permission === 'denied') return 'denied';
      const subscription = await getCurrentSubscription().catch(() => null);
      if (subscription) {
        // Mantiene allineato il proprietario se sullo stesso device cambia account.
        // Account test: non intestare mai la subscription a FlegreaTester.
        if (uid && !(await currentUserIsTestAccount())) {
          await saveSubscription(uid, subscription).catch(() => undefined);
        }
        return 'subscribed';
      }
      return Notification.permission === 'granted' ? 'granted-unsubscribed' : 'default';
    },

    async enable(uid) {
      if (await currentUserIsTestAccount()) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (isIos() && !isStandalone()) return 'needs-install';
      if (!hasPushApis() || !vapidPublicKey || !encryptionPublicKey) return 'unsupported';
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'default';

      const registration = await getRegistration();
      if (!registration) throw new Error('Service worker non disponibile. Riapri l’app e riprova.');
      await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToBytes(vapidPublicKey),
        }));
      try {
        await saveSubscription(uid, subscription);
      } catch (error) {
        if (!existing) await subscription.unsubscribe().catch(() => false);
        throw error;
      }
      return 'subscribed';
    },

    async disable() {
      const subscription = await getCurrentSubscription();
      if (subscription) {
        await removeSavedSubscription(subscription).catch(() => undefined);
        await subscription.unsubscribe();
      }
      return this.getStatus();
    },

    async sendTest() {
      if (await currentUserIsTestAccount()) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!hasPushApis() || Notification.permission !== 'granted') {
        throw new Error('Attiva prima le notifiche.');
      }
      const registration = await getRegistration();
      if (!registration) throw new Error('Service worker non disponibile.');
      await registration.showNotification('Flegrea Match', {
        body: 'Notifica di prova riuscita: sei pronto per partite, sondaggi, passaggi e pagelle.',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: 'flegrea-match-test',
        data: { url: '/?view=profile' },
      });
    },

    async notify(event): Promise<PushNotifyResult> {
      const auth = await getFirebaseAuth();
      const user = auth.currentUser;
      if (!user) throw new Error('Sessione scaduta.');
      if (isTestAccountEmail(user.email)) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      const idToken = await user.getIdToken();
      const response = await fetch('/api/send-push', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(10_000),
      });
      const payload = (await response.json().catch(() => null)) as
        | Partial<PushNotifyResult>
        | { error?: string }
        | null;
      if (!response.ok) {
        throw new Error(
          payload && 'error' in payload && payload.error
            ? payload.error
            : 'Invio notifiche non riuscito.',
        );
      }
      const result = payload as Partial<PushNotifyResult>;
      return {
        sent: result.sent ?? 0,
        failed: result.failed ?? 0,
        expired: result.expired ?? 0,
        alreadySent: result.alreadySent === true,
      };
    },
  };
}
