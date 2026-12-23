import { createRemoteJWKSet, jwtVerify } from 'jose';
import * as webPush from 'web-push';
import type { PushSubscription } from 'web-push';
import {
  buildPollPushNotification,
  buildPushNotification,
  buildRidePushNotification,
  selectAllPushRecipientsExcept,
  selectPushRecipients,
  selectPushRecipientsByUid,
  type PushEventInput,
  type PushNotificationContent,
} from '../src/domain/push.js';
import { checkResultGoals } from '../src/domain/resultGoals.js';
import type { MatchPoll, MatchRecord, TeamSide } from '../src/domain/types.js';
import { decryptPushSubscriptionCiphertext } from '../src/infrastructure/push/subscriptionDecryption.js';

/**
 * Endpoint Vercel push mirate Brotherhood.
 *
 * Il client fornisce solo tipo evento + id entità. Identità, stato,
 * versione dedupe, destinatari e testo sono derivati server-side da
 * Firebase Auth/Firestore. Ogni cambio notificabile incrementa una
 * versione nel documento sorgente; notificationEvents impedisce doppi
 * invii per la stessa versione, ma consente il cambio scelta successivo.
 */

const PROJECT_ID = process.env.VITE_FIREBASE_PROJECT_ID || 'flegrea-match-b66cb';
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const ADMIN_EMAIL = 'domenico.colandrea007@gmail.com';
const TEST_ACCOUNT_EMAIL = 'flegreamatch@gmail.com';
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

interface PreparedEvent {
  recipients: StoredSubscription[];
  notification: PushNotificationContent;
  eventDocumentId: string;
  eventFields: Record<string, FirestoreValue>;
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

function parseBody(body: unknown): Record<string, unknown> {
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    } catch {
      throw new HttpError(400, 'Richiesta non valida.');
    }
  }
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function parseEvent(body: unknown): PushEventInput {
  const data = parseBody(body);
  const type = data.type;
  if (
    type === 'newMatch' ||
    type === 'matchUpdated' ||
    type === 'votingOpen' ||
    type === 'votingClosed' ||
    type === 'resultEntered' ||
    type === 'tabellinoReady'
  ) {
    if (typeof data.matchId !== 'string' || !ID_PATTERN.test(data.matchId)) {
      throw new HttpError(400, 'Evento notifiche non valido.');
    }
    return { type, matchId: data.matchId };
  }
  if (type === 'newPoll' || type === 'pollClosed') {
    if (typeof data.pollId !== 'string' || !ID_PATTERN.test(data.pollId)) {
      throw new HttpError(400, 'Evento notifiche non valido.');
    }
    return { type, pollId: data.pollId };
  }
  if (
    type === 'rideRequested' ||
    type === 'rideBroadcastRequested' ||
    type === 'rideAccepted' ||
    type === 'rideRejected' ||
    type === 'rideConfirmed'
  ) {
    if (
      typeof data.pollId !== 'string' ||
      !ID_PATTERN.test(data.pollId) ||
      typeof data.passengerUid !== 'string' ||
      !ID_PATTERN.test(data.passengerUid)
    ) {
      throw new HttpError(400, 'Evento notifiche non valido.');
    }
    return { type, pollId: data.pollId, passengerUid: data.passengerUid };
  }
  throw new HttpError(400, 'Evento notifiche non valido.');
}

async function verifyCaller(
  req: ApiRequest,
): Promise<{ uid: string; email: string; idToken: string }> {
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
    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      idToken,
    };
  } catch {
    throw new HttpError(401, 'Sessione non valida o scaduta.');
  }
}

function isAdmin(email: string): boolean {
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

function isTestAccountEmail(email: string): boolean {
  return email.trim().toLowerCase() === TEST_ACCOUNT_EMAIL;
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

async function readDocument(
  idToken: string,
  path: string,
  notFoundMessage: string,
): Promise<FirestoreDocument> {
  const response = await firestoreFetch(idToken, path);
  if (response.status === 404) throw new HttpError(404, notFoundMessage);
  if (!response.ok) throw new HttpError(502, 'Lettura dati notifiche non riuscita.');
  return (await response.json()) as FirestoreDocument;
}

async function listDocuments(
  idToken: string,
  path: string,
): Promise<FirestoreDocument[]> {
  const documents: FirestoreDocument[] = [];
  let pageToken = '';
  do {
    const query = new URLSearchParams({ pageSize: '1000' });
    if (pageToken) query.set('pageToken', pageToken);
    const response = await firestoreFetch(idToken, `${path}?${query.toString()}`);
    if (!response.ok) throw new HttpError(502, 'Lettura dati notifiche non riuscita.');
    const payload = (await response.json()) as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    };
    documents.push(...(payload.documents ?? []));
    pageToken = payload.nextPageToken ?? '';
  } while (pageToken);
  return documents;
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

function mapFields(
  fields: Record<string, FirestoreValue> | undefined,
  name: string,
): Record<string, FirestoreValue> {
  const map = fields?.[name]?.mapValue as
    | { fields?: Record<string, FirestoreValue> }
    | undefined;
  return map?.fields ?? {};
}

function numberMapField(
  fields: Record<string, FirestoreValue> | undefined,
  name: string,
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(mapFields(fields, name)).flatMap(([key, value]) => {
      const raw = value.integerValue ?? value.doubleValue;
      const parsed = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : NaN;
      return Number.isFinite(parsed) ? [[key, parsed]] : [];
    }),
  );
}

function timestampFieldMs(
  fields: Record<string, FirestoreValue> | undefined,
  name: string,
): number | undefined {
  const raw = fields?.[name]?.timestampValue;
  if (typeof raw !== 'string') return undefined;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function mapMatch(matchId: string, document: FirestoreDocument): MatchRecord {
  const fields = document.fields;
  const attendance = mapFields(fields, 'attendance');
  const score = mapFields(fields, 'score');
  const rawStatus = stringField(fields, 'status');
  return {
    id: matchId,
    groupId: stringField(fields, 'groupId'),
    mode: stringField(fields, 'mode') === '8v8' ? '8v8' : '5v5',
    isoDate: stringField(fields, 'isoDate'),
    dateLabel: stringField(fields, 'dateLabel'),
    time: stringField(fields, 'time'),
    location: stringField(fields, 'location'),
    createdBy: stringField(fields, 'createdBy'),
    createdByName: stringField(fields, 'createdByName'),
    status: rawStatus === 'voting' || rawStatus === 'completed' ? rawStatus : 'scheduled',
    attendance: {
      in: stringArrayField(attendance, 'in'),
      maybe: stringArrayField(attendance, 'maybe'),
      out: stringArrayField(attendance, 'out'),
    },
    playedPlayerIds: stringArrayField(fields, 'playedPlayerIds'),
    selectedPlayerIds: stringArrayField(fields, 'selectedPlayerIds'),
    completeVoterIds: stringArrayField(fields, 'completeVoterIds'),
    votingAutoClosed: fields?.votingAutoClosed?.booleanValue === true,
    guestCount: numberField(fields, 'guestCount'),
    score: {
      teamA: numberField(score, 'teamA'),
      teamB: numberField(score, 'teamB'),
    },
    resultEntered: fields?.resultEntered?.booleanValue === true,
    resultEnteredAtMs: timestampFieldMs(fields, 'resultEnteredAt'),
    goalDeclarationPlayerIds: stringArrayField(fields, 'goalDeclarationPlayerIds'),
    goalsByUser: numberMapField(fields, 'goalsByUser'),
    ownGoalsByUser: numberMapField(fields, 'ownGoalsByUser'),
    guestGoalsByGuest: numberMapField(fields, 'guestGoalsByGuest'),
    guestOwnGoalsByGuest: numberMapField(fields, 'guestOwnGoalsByGuest'),
    teamAssignments: Object.fromEntries(
      Object.entries(mapFields(fields, 'teamAssignments')).flatMap(([key, value]) =>
        value.stringValue === 'teamA' || value.stringValue === 'teamB'
          ? [[key, value.stringValue as TeamSide]]
          : [],
      ),
    ),
    votingDeadlineAtMs: timestampFieldMs(fields, 'votingDeadlineAt'),
    finalMatchVotes: {},
    notificationVersion: Math.max(0, Math.floor(numberField(fields, 'notificationVersion'))),
  };
}

interface PollData {
  poll: MatchPoll;
  votes: Record<string, string>;
  options: Array<{ id: string; isoDate: string; time: string; location: string; label?: string }>;
}

function mapPoll(pollId: string, document: FirestoreDocument): PollData {
  const fields = document.fields;
  const optionValues =
    (fields?.options?.arrayValue as { values?: FirestoreValue[] } | undefined)?.values ?? [];
  const options = optionValues.flatMap((value) => {
    const optionFields = (value.mapValue as { fields?: Record<string, FirestoreValue> } | undefined)
      ?.fields;
    if (!optionFields) return [];
    return [
      {
        id: stringField(optionFields, 'id'),
        isoDate: stringField(optionFields, 'isoDate'),
        time: stringField(optionFields, 'time'),
        location: stringField(optionFields, 'location'),
        label: stringField(optionFields, 'label') || undefined,
      },
    ];
  });
  const voteFields = mapFields(fields, 'votes');
  const votes = Object.fromEntries(
    Object.entries(voteFields).flatMap(([uid, value]) =>
      typeof value.stringValue === 'string' ? [[uid, value.stringValue]] : [],
    ),
  );
  const rawKind = stringField(fields, 'kind');
  const poll: MatchPoll = {
    id: pollId,
    groupId: stringField(fields, 'groupId'),
    question: stringField(fields, 'question'),
    createdBy: stringField(fields, 'createdBy'),
    createdByName: stringField(fields, 'createdByName'),
    status: stringField(fields, 'status') === 'closed' ? 'closed' : 'open',
    kind: rawKind === 'yesNo' ? 'yesNo' : rawKind === 'carpool' ? 'carpool' : 'schedule',
    linkedMatchId: stringField(fields, 'linkedMatchId') || undefined,
    options,
    votes,
    notificationVersion: Math.max(0, Math.floor(numberField(fields, 'notificationVersion'))),
  };
  return { poll, votes, options };
}

async function readSubscriptions(idToken: string): Promise<StoredSubscription[]> {
  const [documents, users] = await Promise.all([
    listDocuments(idToken, '/pushSubscriptions'),
    listDocuments(idToken, '/users'),
  ]);
  const testAccountUids = new Set(
    users.flatMap((document) => {
      const uid = document.name.split('/').pop() ?? '';
      const isTest =
        document.fields?.isTestAccount?.booleanValue === true ||
        isTestAccountEmail(stringField(document.fields, 'email'));
      return uid && isTest ? [uid] : [];
    }),
  );
  return documents.flatMap((document) => {
    const uid = stringField(document.fields, 'uid');
    const ciphertext = stringField(document.fields, 'ciphertext');
    return uid && ciphertext && !testAccountUids.has(uid) ? [{ uid, ciphertext }] : [];
  });
}

async function readUserName(idToken: string, uid: string): Promise<string> {
  try {
    const document = await readDocument(
      idToken,
      `/users/${encodeURIComponent(uid)}`,
      'Membro non trovato.',
    );
    return stringField(document.fields, 'name') || 'Un compagno Brotherhood';
  } catch {
    return 'Un compagno Brotherhood';
  }
}

function eventFields(
  uid: string,
  type: PushEventInput['type'],
  version: number,
  ids: { matchId?: string; pollId?: string; passengerUid?: string; driverUid?: string },
): Record<string, FirestoreValue> {
  return {
    uid: { stringValue: uid },
    type: { stringValue: type },
    ...(ids.matchId ? { matchId: { stringValue: ids.matchId } } : {}),
    ...(ids.pollId ? { pollId: { stringValue: ids.pollId } } : {}),
    ...(ids.passengerUid ? { passengerUid: { stringValue: ids.passengerUid } } : {}),
    ...(ids.driverUid ? { driverUid: { stringValue: ids.driverUid } } : {}),
    eventVersion: { integerValue: String(version) },
    createdAt: { timestampValue: new Date().toISOString() },
  };
}

async function claimNotificationEvent(
  idToken: string,
  documentId: string,
  fields: Record<string, FirestoreValue>,
): Promise<boolean> {
  const response = await firestoreFetch(
    idToken,
    `/notificationEvents?documentId=${encodeURIComponent(documentId)}`,
    { method: 'POST', body: JSON.stringify({ fields }) },
  );
  if (response.status === 409) return false;
  if (!response.ok) throw new HttpError(502, 'Registrazione evento notifiche non riuscita.');
  return true;
}

async function readAdminUid(idToken: string): Promise<string | undefined> {
  const documents = await listDocuments(idToken, '/users');
  const admin = documents.find(
    (document) => stringField(document.fields, 'email').toLowerCase() === ADMIN_EMAIL,
  );
  return admin?.name.split('/').pop();
}

async function prepareMatchEvent(
  event: Extract<PushEventInput, { matchId: string }>,
  caller: { uid: string; email: string; idToken: string },
  subscriptions: StoredSubscription[],
): Promise<PreparedEvent> {
  const document = await readDocument(
    caller.idToken,
    `/matches/${encodeURIComponent(event.matchId)}`,
    'Partita non trovata.',
  );
  const match = mapMatch(event.matchId, document);
  const version = match.notificationVersion ?? 0;
  if (match.groupId !== 'brotherhood') {
    throw new HttpError(403, 'Partita non appartenente a Brotherhood.');
  }
  if (event.type === 'newMatch') {
    if (match.status !== 'scheduled' || match.createdBy !== caller.uid || version !== 0) {
      throw new HttpError(403, 'Evento nuova partita non autorizzato.');
    }
  } else if (event.type === 'matchUpdated') {
    if (
      version < 1 ||
      (match.createdBy !== caller.uid && !isAdmin(caller.email))
    ) {
      throw new HttpError(403, 'Evento modifica partita non autorizzato.');
    }
  } else if (event.type === 'votingOpen') {
    if (!isAdmin(caller.email) || match.status !== 'voting' || version < 1) {
      throw new HttpError(403, 'Evento pagelle aperte non autorizzato.');
    }
  } else if (event.type === 'resultEntered') {
    if (
      !match.resultEntered ||
      match.status !== 'scheduled' ||
      version < 1 ||
      (match.createdBy !== caller.uid && !isAdmin(caller.email))
    ) {
      throw new HttpError(403, 'Evento risultato inserito non autorizzato.');
    }
  } else if (event.type === 'tabellinoReady') {
    const check = checkResultGoals(match, match.teamAssignments ?? {});
    const played = match.playedPlayerIds ?? [];
    if (
      !check.readyToOpenVoting ||
      match.status !== 'scheduled' ||
      version < 1 ||
      !(
        isAdmin(caller.email) ||
        match.createdBy === caller.uid ||
        played.includes(caller.uid)
      )
    ) {
      throw new HttpError(403, 'Evento tabellino pronto non autorizzato.');
    }
  } else if (
    match.status !== 'completed' ||
    version < 1 ||
    !(
      isAdmin(caller.email) ||
      (match.votingAutoClosed &&
        ((match.completeVoterIds ?? []).includes(caller.uid) ||
          (match.playedPlayerIds ?? []).includes(caller.uid) ||
          (typeof match.votingDeadlineAtMs === 'number' &&
            match.votingDeadlineAtMs <= Date.now())))
    )
  ) {
    throw new HttpError(403, 'Evento pagelle chiuse non autorizzato.');
  }
  const notification = buildPushNotification(event.type, match);
  return {
    recipients: selectPushRecipients(
      subscriptions,
      event.type,
      match,
      caller.uid,
      event.type === 'tabellinoReady' ? await readAdminUid(caller.idToken) : undefined,
    ),
    notification: {
      ...notification,
      url: `${notification.url}&matchId=${encodeURIComponent(match.id)}`,
    },
    eventDocumentId: `${event.type}_${match.id}_v${version}`,
    eventFields: eventFields(caller.uid, event.type, version, { matchId: match.id }),
  };
}

function pollResultSummary(data: PollData): string {
  const { poll, votes, options } = data;
  if (poll.kind === 'carpool') {
    return `Organizzazione auto chiusa: ${poll.question}`;
  }
  const counts = options.map((option) => ({
    option,
    votes: Object.values(votes).filter((optionId) => optionId === option.id).length,
  }));
  const winner = [...counts].sort((a, b) => b.votes - a.votes)[0];
  if (!winner || winner.votes === 0) return `Sondaggio chiuso senza voti: ${poll.question}`;
  const label =
    winner.option.label ||
    `${winner.option.isoDate} ore ${winner.option.time}${winner.option.location ? ` · ${winner.option.location}` : ''}`;
  return `Risultato: ${label} (${winner.votes} ${winner.votes === 1 ? 'voto' : 'voti'}). ${poll.question}`;
}

async function preparePollEvent(
  event: Extract<PushEventInput, { type: 'newPoll' | 'pollClosed' }>,
  caller: { uid: string; email: string; idToken: string },
  subscriptions: StoredSubscription[],
): Promise<PreparedEvent> {
  const document = await readDocument(
    caller.idToken,
    `/polls/${encodeURIComponent(event.pollId)}`,
    'Sondaggio non trovato.',
  );
  const data = mapPoll(event.pollId, document);
  const { poll } = data;
  const version = poll.notificationVersion ?? 0;
  if (poll.groupId !== 'brotherhood') {
    throw new HttpError(403, 'Evento sondaggio non autorizzato.');
  }
  if (event.type === 'newPoll') {
    // Qualsiasi membro attivo creatore; destinatari tutti tranne lui,
    // admin incluso se non è il creatore.
    if (poll.status !== 'open' || poll.createdBy !== caller.uid || version !== 0) {
      throw new HttpError(403, 'Evento nuovo sondaggio non autorizzato.');
    }
  } else if (
    poll.status !== 'closed' ||
    version < 1 ||
    (poll.createdBy !== caller.uid && !isAdmin(caller.email))
  ) {
    throw new HttpError(403, 'Evento sondaggio chiuso non autorizzato.');
  }
  return {
    recipients: selectAllPushRecipientsExcept(subscriptions, caller.uid),
    notification: buildPollPushNotification(
      event.type,
      poll,
      event.type === 'pollClosed' ? pollResultSummary(data) : '',
    ),
    eventDocumentId: `${event.type}_${poll.id}_v${version}`,
    eventFields: eventFields(caller.uid, event.type, version, { pollId: poll.id }),
  };
}

async function prepareRideEvent(
  event: Extract<PushEventInput, { passengerUid: string }>,
  caller: { uid: string; email: string; idToken: string },
  subscriptions: StoredSubscription[],
): Promise<PreparedEvent> {
  const [pollDocument, requestDocument] = await Promise.all([
    readDocument(
      caller.idToken,
      `/polls/${encodeURIComponent(event.pollId)}`,
      'Sondaggio auto non trovato.',
    ),
    readDocument(
      caller.idToken,
      `/polls/${encodeURIComponent(event.pollId)}/rideRequests/${encodeURIComponent(event.passengerUid)}`,
      'Richiesta di passaggio non trovata.',
    ),
  ]);
  const { poll } = mapPoll(event.pollId, pollDocument);
  const fields = requestDocument.fields;
  const passengerUid = stringField(fields, 'passengerUid');
  const driverUid = stringField(fields, 'driverUid');
  const status = stringField(fields, 'status');
  const mode = stringField(fields, 'mode') === 'broadcast' ? 'broadcast' : 'direct';
  const responseFields = mapFields(fields, 'responses');
  const responses = Object.fromEntries(
    Object.entries(responseFields).flatMap(([uid, value]) =>
      typeof value.stringValue === 'string' ? [[uid, value.stringValue]] : [],
    ),
  );
  const version = Math.max(0, Math.floor(numberField(fields, 'version')));
  if (
    poll.groupId !== 'brotherhood' ||
    poll.kind !== 'carpool' ||
    poll.status !== 'open' ||
    !poll.linkedMatchId ||
    passengerUid !== event.passengerUid ||
    version < 1
  ) {
    throw new HttpError(403, 'Evento passaggio non autorizzato.');
  }

  // driverUid dell'evento: autista diretto, rispondente broadcast o scelto.
  let eventDriverUid = driverUid;
  if (event.type === 'rideRequested') {
    if (
      mode !== 'direct' ||
      !driverUid ||
      driverUid === passengerUid ||
      status !== 'pending' ||
      (caller.uid !== passengerUid && !isAdmin(caller.email))
    ) {
      throw new HttpError(403, 'Evento passaggio non autorizzato.');
    }
  } else if (event.type === 'rideBroadcastRequested') {
    eventDriverUid = '';
    if (
      mode !== 'broadcast' ||
      status !== 'pending' ||
      driverUid ||
      (caller.uid !== passengerUid && !isAdmin(caller.email))
    ) {
      throw new HttpError(403, 'Evento passaggio non autorizzato.');
    }
  } else if (event.type === 'rideConfirmed') {
    if (
      mode !== 'broadcast' ||
      status !== 'accepted' ||
      !driverUid ||
      responses[driverUid] !== 'accepted' ||
      (caller.uid !== passengerUid && !isAdmin(caller.email))
    ) {
      throw new HttpError(403, 'Evento passaggio non autorizzato.');
    }
  } else {
    const expected = event.type === 'rideAccepted' ? 'accepted' : 'rejected';
    if (mode === 'broadcast') {
      // Il chiamante è il rispondente: la sua risposta deve esistere.
      eventDriverUid = caller.uid;
      if (
        status !== 'pending' ||
        driverUid ||
        caller.uid === passengerUid ||
        responses[caller.uid] !== expected
      ) {
        throw new HttpError(403, 'Evento passaggio non autorizzato.');
      }
    } else if (
      !driverUid ||
      driverUid === passengerUid ||
      status !== expected ||
      (caller.uid !== driverUid && !isAdmin(caller.email))
    ) {
      throw new HttpError(403, 'Evento passaggio non autorizzato.');
    }
  }

  const linkedMatch = await readDocument(
    caller.idToken,
    `/matches/${encodeURIComponent(poll.linkedMatchId)}`,
    'Partita non trovata.',
  )
    .then((document) => mapMatch(poll.linkedMatchId as string, document))
    .catch(() => null);
  const [passengerName, driverName] = await Promise.all([
    readUserName(caller.idToken, passengerUid),
    eventDriverUid
      ? readUserName(caller.idToken, eventDriverUid)
      : Promise.resolve('Un compagno Brotherhood'),
  ]);

  let recipients: StoredSubscription[];
  if (event.type === 'rideBroadcastRequested') {
    // Tutti gli altri convocati della prossima partita.
    const selected = linkedMatch?.selectedPlayerIds ?? [];
    const confirmed = linkedMatch?.attendance.in ?? [];
    const targets = selected.length > 0 ? selected : confirmed;
    recipients =
      targets.length > 0
        ? selectPushRecipientsByUid(subscriptions, targets, passengerUid)
        : selectAllPushRecipientsExcept(subscriptions, passengerUid);
  } else if (event.type === 'rideRequested' || event.type === 'rideConfirmed') {
    recipients = selectPushRecipientsByUid(subscriptions, [eventDriverUid]);
  } else {
    recipients = selectPushRecipientsByUid(subscriptions, [passengerUid]);
  }

  return {
    recipients,
    notification: buildRidePushNotification(event.type, {
      pollId: poll.id,
      passengerName,
      driverName,
      broadcast: mode === 'broadcast',
      matchLabel: linkedMatch
        ? `${linkedMatch.dateLabel.toLowerCase()} alle ${linkedMatch.time} a ${linkedMatch.location}`
        : undefined,
    }),
    eventDocumentId: `${event.type}_${poll.id}_${passengerUid}_v${version}`,
    eventFields: eventFields(caller.uid, event.type, version, {
      pollId: poll.id,
      passengerUid,
      driverUid: eventDriverUid,
    }),
  };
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
  const plaintext = decryptPushSubscriptionCiphertext(ciphertext, privateKeyPem);
  const parsed = JSON.parse(plaintext) as Partial<PushSubscription>;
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

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Metodo non consentito.');
    const event = parseEvent(req.body);
    const caller = await verifyCaller(req);
    if (isTestAccountEmail(caller.email)) {
      throw new HttpError(403, 'Account test in sola lettura: notifiche non consentite.');
    }
    const subscriptions = await readSubscriptions(caller.idToken);
    const prepared =
      'matchId' in event
        ? await prepareMatchEvent(event, caller, subscriptions)
        : 'passengerUid' in event
          ? await prepareRideEvent(event, caller, subscriptions)
          : await preparePollEvent(event, caller, subscriptions);

    const claimed = await claimNotificationEvent(
      caller.idToken,
      prepared.eventDocumentId,
      prepared.eventFields,
    );
    if (!claimed) {
      res.status(200).json({ sent: 0, failed: 0, expired: 0, alreadySent: true });
      return;
    }

    const payload = JSON.stringify({
      ...prepared.notification,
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
      prepared.recipients.map(async (recipient) => {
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
