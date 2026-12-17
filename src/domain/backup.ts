/**
 * Formato del backup scaricabile dall'admin.
 *
 * Il file contiene i documenti Firestore grezzi (id + data), non gli
 * oggetti derivati mostrati in app: in particolare i voti delle partite
 * concluse vivono nella sottocollezione matches/{id}/votes e, quando le
 * pagelle si chiudono automaticamente, finalMatchVotes resta vuoto nel
 * documento partita. Senza quei voti le medie non sono ricostruibili.
 *
 * Esclusi di proposito:
 * - pushSubscriptions: endpoint cifrati, si riattivano dal Profilo;
 * - notificationEvents: solo deduplica delle push;
 * - account Auth/password: Firebase non li esporta dall'app, gli account
 *   si ricreano a mano e i profili nel backup si ricollegano per email.
 */

export interface BackupDocument {
  id: string;
  data: Record<string, unknown>;
}

export interface BackupMatch extends BackupDocument {
  /** Voti individuali: solo partite concluse o con scadenza pagelle passata. */
  votes: BackupDocument[];
  /** Premi divertenti: solo pagelle concluse/scadute, come i voti. */
  awardVotes?: BackupDocument[];
}

export interface BackupPoll extends BackupDocument {
  carDrivers: BackupDocument[];
  rideRequests: BackupDocument[];
}

export interface FlegreaMatchBackup {
  app: 'FlegreaMatch';
  backupVersion: 6;
  exportedAt: string;
  groupId: string;
  counts: {
    users: number;
    avatarClaims: number;
    groups: number;
    matches: number;
    matchVotes: number;
    matchAwardVotes: number;
    polls: number;
    carDrivers: number;
    rideRequests: number;
    cardRatings: number;
    simulationResults: number;
    simulationRooms: number;
    simulationTournaments: number;
  };
  excluded: string[];
  users: BackupDocument[];
  avatarClaims: BackupDocument[];
  groups: BackupDocument[];
  matches: BackupMatch[];
  polls: BackupPoll[];
  cardRatings: BackupDocument[];
  simulationResults: BackupDocument[];
  simulationRooms: BackupDocument[];
  simulationTournaments: BackupDocument[];
}

/**
 * I voti individuali entrano nel backup solo quando non sono più segreti:
 * partita completata oppure scadenza pagelle già passata. Durante una
 * votazione aperta il file resta scaricabile senza esporre chi ha votato
 * cosa; in quel caso, se il database andasse perso a votazione in corso,
 * andrebbero persi solo i voti non ancora chiusi.
 */
export function shouldIncludeMatchVotes(
  data: Record<string, unknown>,
  nowMs: number,
): boolean {
  if (data.status === 'completed') return true;
  const deadline = data.votingDeadlineAt;
  const deadlineMs = timestampToMs(deadline);
  return deadlineMs !== null && deadlineMs <= nowMs;
}

function timestampToMs(value: unknown): number | null {
  if (value instanceof Date) return value.getTime();
  if (
    value !== null &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (
    value !== null &&
    typeof value === 'object' &&
    '__flegreamatchTimestamp' in value &&
    typeof (value as { __flegreamatchTimestamp: unknown })
      .__flegreamatchTimestamp === 'string'
  ) {
    const parsed = Date.parse(
      (value as { __flegreamatchTimestamp: string }).__flegreamatchTimestamp,
    );
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

/**
 * Rende un valore Firestore serializzabile in JSON senza perdere le date:
 * Timestamp/Date diventano stringhe ISO con marcatore, così un ripristino
 * futuro può distinguerle da una stringa normale.
 */
export function serializeBackupValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return { __flegreamatchTimestamp: value.toISOString() };
  }
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    const date = (value as { toDate: () => Date }).toDate();
    return { __flegreamatchTimestamp: date.toISOString() };
  }
  if (Array.isArray(value)) return value.map(serializeBackupValue);
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        serializeBackupValue(item),
      ]),
    );
  }
  return value;
}

export function serializeBackupDocument(
  id: string,
  data: Record<string, unknown>,
): BackupDocument {
  return {
    id,
    data: serializeBackupValue(data) as Record<string, unknown>,
  };
}

export function buildBackup(input: {
  exportedAt: string;
  groupId: string;
  users: BackupDocument[];
  avatarClaims: BackupDocument[];
  groups: BackupDocument[];
  matches: BackupMatch[];
  polls: BackupPoll[];
  cardRatings?: BackupDocument[];
  simulationResults?: BackupDocument[];
  simulationRooms?: BackupDocument[];
  simulationTournaments?: BackupDocument[];
}): FlegreaMatchBackup {
  return {
    app: 'FlegreaMatch',
    backupVersion: 6,
    exportedAt: input.exportedAt,
    groupId: input.groupId,
    counts: {
      users: input.users.length,
      avatarClaims: input.avatarClaims.length,
      groups: input.groups.length,
      matches: input.matches.length,
      matchVotes: input.matches.reduce(
        (total, match) => total + match.votes.length,
        0,
      ),
      matchAwardVotes: input.matches.reduce(
        (total, match) => total + (match.awardVotes?.length ?? 0),
        0,
      ),
      polls: input.polls.length,
      carDrivers: input.polls.reduce(
        (total, poll) => total + poll.carDrivers.length,
        0,
      ),
      rideRequests: input.polls.reduce(
        (total, poll) => total + poll.rideRequests.length,
        0,
      ),
      cardRatings: input.cardRatings?.length ?? 0,
      simulationResults: input.simulationResults?.length ?? 0,
      simulationRooms: input.simulationRooms?.length ?? 0,
      simulationTournaments: input.simulationTournaments?.length ?? 0,
    },
    excluded: [
      'pushSubscriptions (endpoint cifrati: si riattivano dal Profilo)',
      'notificationEvents (solo deduplica push)',
      'account Auth e password (non esportabili: si ricreano a mano, profili ricollegabili per email)',
      'voti individuali e premi divertenti di pagelle ancora aperte e non scadute (restano segreti)',
    ],
    users: input.users,
    avatarClaims: input.avatarClaims,
    groups: input.groups,
    matches: input.matches,
    polls: input.polls,
    cardRatings: input.cardRatings ?? [],
    simulationResults: input.simulationResults ?? [],
    simulationRooms: input.simulationRooms ?? [],
    simulationTournaments: input.simulationTournaments ?? [],
  };
}
