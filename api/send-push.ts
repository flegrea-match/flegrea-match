import { constants, privateDecrypt } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import * as webPush from 'web-push';
import type { PushSubscription } from 'web-push';
import {
  buildPushNotification,
  getVotingPlayerIds,
  selectPushRecipients,
  type PushNotificationType,
} from '../src/domain/push.js';
import type { MatchRecord } from '../src/domain/types.js';

/**
 * Endpoint Vercel per le sole notifiche scelte da Domenico:
 * nuova partita e pagelle aperte.
 *
 * Sicurezza: il client fornisce solo tipo evento + matchId. Identità,
 * validazione, destinatari e testo sono derivati server-side da Firebase
 * Auth/Firestore. Le subscription in Firestore sono cifrate RSA-OAEP.
 */

const PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'flegrea-match-b66cb';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const googleJwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
}

type FirestoreValue = Record<string, unknown>;
interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

interface StoredSubscription {
  uid: string;
  ciphertext: string;
}

class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function headerValue(req: ApiRequest, name: string): string {
  const value = req.headers[name] ?? req.headers[name.toLowerCase()];
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

function parseBody(body: unknown): { type?: unknown; matchId?: unknown } {
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as { type?: unknown; matchId?: unknown };
    } catch {
      throw new HttpError(400, 'Richiesta non valida.');
    }
  }
  return body && typeof body === 'object' ? (body as { type?: unknown; matchId?: unknown }) : {};
}

async function verifyCaller(req: ApiRequest): Promise<{ uid: string; idToken: string }> {
  const authorization = headerValue(req, 'authorization');
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new HttpError(401, 'Accesso richiesto.');
  const idToken = match[1];
  try {
    const { payload } = await jwtVerify(idToken, googleJwks, {
      issuer: `https://securetoken.google.com/${PROJECT_ID}`,
      audience: PROJECT_ID,
    });
    if (!payload.sub) throw new Error('missing subject');
    return { uid: payload.sub, idToken };
  } catch {
    throw new HttpError(401, 'Sessione non valida o scaduta.');
  }
}

async function firestoreFetch(
  idToken: string,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(`${FIRESTORE_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
}

function stringField(fields: Record<string, FirestoreValue> | undefined, name: string): string {
  const value = fields?.[name]?.stringValue;
  return typeof value === 'string' ? value : '';
}

function numberField(fields: Record<string, FirestoreValue> | undefined, name: string): number {
  const value = fields?.[name];
  const raw = value?.integerValue ?? value?.doubleValue;
  const parsed = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

function stringArrayField(
  fields: Record<string, FirestoreValue> | undefined,
  name: string,
): string[] {
  const values = (fields?.[name]?.arrayValue as { values?: FirestoreValue[] } | undefined)?.values;
  return Array.isArray(values)
    ? values.flatMap((value) =>
        typeof value.stringValue === 'string' ? [value.stringValue] : [],
      )
    : [];
}

function mapFields(document: FirestoreDocument): Record<string, FirestoreValue> {
  const attendance = document.fields?.attendance?.mapValue as
    | { fields?: Record<string, FirestoreValue> }
    | undefined;
  return attendance?.fields ?? {};
}

function scoreFields(document: FirestoreDocument): Record<string, FirestoreValue> {
  const score = document.fields?.score?.mapValue as
    | { fields?: Record<string, FirestoreValue> }
    | undefined;
  return score?.fields ?? {};
}

function mapMatch(matchId: string, document: FirestoreDocument): MatchRecord {
  const fields = document.fields;
  const attendance = mapFields(document);
  const score = scoreFields(document);
  const mode = stringField(fields, 'mode') === '8v8' ? '8v8' : '5v5';
  const rawStatus = stringField(fields, 'status');
  const status =
    rawStatus === 'voting' || rawStatus === 'completed' ? rawStatus : 'scheduled';
  return {
    id: matchId,
    groupId: stringField(fields, 'groupId'),
    mode,
    isoDate: stringField(fields, 'isoDate'),
    dateLabel: stringField(fields, 'dateLabel'),
    time: stringField(fields, 'time'),
    location: stringField(fields, 'location'),
    createdBy: stringField(fields, 'createdBy'),
    createdByName: stringField(fields, 'createdByName'),
    status,
    attendance: {
      in: stringArrayField(attendance, 'in'),
      maybe: stringArrayField(attendance, 'maybe'),
      out: stringArrayField(attendance, 'out'),
    },
    playedPlayerIds: stringArrayField(fields, 'playedPlayerIds'),
    selectedPlayerIds: stringArrayField(fields, 'selectedPlayerIds'),
    guestCount: numberField(fields, 'guestCount'),
    score: {
      teamA: numberField(score, 'teamA'),
      teamB: numberField(score, 'teamB'),
    },
    goalsByUser: {},
    finalMatchVotes: {},
  };
}

async function readMatch(idToken: string, matchId: string): Promise<MatchRecord> {
  const response = await firestoreFetch(idToken, `/matches/${encodeURIComponent(matchId)}`);
  if (response.status === 404) throw new HttpError(404, 'Partita non trovata.');
  if (!response.ok) throw new HttpError(502, 'Lettura partita non riuscita.');
  return mapMatch(matchId, (await response.json()) as FirestoreDocument);
}

async function readSubscriptions(idToken: string): Promise<StoredSubscription[]> {
  const subscriptions: StoredSubscription[] = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({ pageSize: '1000' });
    if (pageToken) query.set('pageToken', pageToken);
    const response = await firestoreFetch(idToken, `/pushSubscriptions?${query.toString()}`);
    if (!response.ok) throw new HttpError(502, 'Lettura dispositivi notifiche non riuscita.');
    const payload = (await response.json()) as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    };
    for (const document of payload.documents ?? []) {
      const uid = stringField(document.fields, 'uid');
      const ciphertext = stringField(document.fields, 'ciphertext');
      if (uid && ciphertext) subscriptions.push({ uid, ciphertext });
    }
    pageToken = payload.nextPageToken ?? '';
  } while (pageToken);
  return subscriptions;
}

async function claimNotificationEvent(
  idToken: string,
  uid: string,
  type: PushNotificationType,
  matchId: string,
): Promise<boolean> {
  const documentId = `${matchId}_${type}`;
  const response = await firestoreFetch(
    idToken,
    `/notificationEvents?documentId=${encodeURIComponent(documentId)}`,
    {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          uid: { stringValue: uid },
          type: { stringValue: type },
          matchId: { stringValue: matchId },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    },
  );
  if (response.status === 409) return false;
  if (!response.ok) throw new HttpError(502, 'Registrazione evento notifiche non riuscita.');
  return true;
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new HttpError(500, 'Notifiche non configurate sul server.');
  return value;
}

function decryptSubscription(ciphertext: string): PushSubscription {
  const privateKeyPem = Buffer.from(
    requiredEnv('PUSH_ENCRYPTION_PRIVATE_KEY'),
    'base64url',
  ).toString('utf8');
  const plaintext = privateDecrypt(
    {
      key: privateKeyPem,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    Buffer.from(ciphertext, 'base64url'),
  );
  const parsed = JSON.parse(plaintext.toString('utf8')) as Partial<PushSubscription>;
  if (
    typeof parsed.endpoint !== 'string' ||
    !parsed.endpoint.startsWith('https://') ||
    typeof parsed.keys?.p256dh !== 'string' ||
    typeof parsed.keys?.auth !== 'string'
  ) {
    throw new Error('subscription non valida');
  }
  return parsed as PushSubscription;
}

function validateEvent(type: PushNotificationType, match: MatchRecord, uid: string): void {
  if (match.groupId !== 'brotherhood') {
    throw new HttpError(403, 'Partita non appartenente a Brotherhood.');
  }
  if (type === 'newMatch') {
    if (match.status !== 'scheduled' || match.createdBy !== uid) {
      throw new HttpError(403, 'Evento nuova partita non autorizzato.');
    }
    return;
  }
  if (
    match.status !== 'voting' ||
    (match.createdBy !== uid && !getVotingPlayerIds(match).includes(uid))
  ) {
    throw new HttpError(403, 'Evento pagelle non autorizzato.');
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Metodo non consentito.');
    const { type, matchId } = parseBody(req.body);
    if (
      (type !== 'newMatch' && type !== 'votingOpen') ||
      typeof matchId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(matchId)
    ) {
      throw new HttpError(400, 'Evento notifiche non valido.');
    }

    const { uid, idToken } = await verifyCaller(req);
    const match = await readMatch(idToken, matchId);
    validateEvent(type, match, uid);

    const subscriptions = await readSubscriptions(idToken);
    const claimed = await claimNotificationEvent(idToken, uid, type, matchId);
    if (!claimed) {
      res.status(200).json({ sent: 0, failed: 0, expired: 0, alreadySent: true });
      return;
    }

    const recipients = selectPushRecipients(subscriptions, type, match, uid);
    const notification = buildPushNotification(type, match);
    const payload = JSON.stringify({
      ...notification,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
    });

    webPush.setVapidDetails(
      requiredEnv('VAPID_SUBJECT'),
      requiredEnv('VITE_VAPID_PUBLIC_KEY'),
      requiredEnv('VAPID_PRIVATE_KEY'),
    );

    let sent = 0;
    let failed = 0;
    let expired = 0;
    await Promise.all(
      recipients.map(async (recipient) => {
        try {
          await webPush.sendNotification(decryptSubscription(recipient.ciphertext), payload, {
            TTL: 60 * 60 * 24,
            urgency: 'high',
          });
          sent += 1;
        } catch (error) {
          const statusCode =
            typeof error === 'object' && error !== null && 'statusCode' in error
              ? Number((error as { statusCode?: unknown }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) expired += 1;
          else failed += 1;
        }
      }),
    );

    res.status(200).json({ sent, failed, expired, alreadySent: false });
  } catch (error) {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    console.error('send-push failed');
    res.status(500).json({ error: 'Invio notifiche non riuscito.' });
  }
}
