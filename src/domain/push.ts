import { getPlayedPlayerIds } from './selection.js';
import type { MatchRecord } from './types.js';

/** Eventi push scelti per Brotherhood: nessun promemoria o spam. */
export type PushNotificationType = 'newMatch' | 'votingOpen';

export type PushStatus =
  | 'unsupported'
  | 'needs-install'
  | 'default'
  | 'granted-unsubscribed'
  | 'subscribed'
  | 'denied';

export interface PushSubscriptionOwner {
  uid: string;
}

export interface PushNotificationContent {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/**
 * Pagelle e push riguardano solo chi ha giocato. La logica di
 * fallback per le vecchie partite vive in domain/selection.
 */
export function getVotingPlayerIds(
  match: Pick<MatchRecord, 'attendance' | 'playedPlayerIds' | 'selectedPlayerIds'>,
): string[] {
  return getPlayedPlayerIds(match);
}

export function selectPushRecipients<T extends PushSubscriptionOwner>(
  subscriptions: T[],
  type: PushNotificationType,
  match: Pick<MatchRecord, 'createdBy' | 'attendance' | 'playedPlayerIds' | 'selectedPlayerIds'>,
  callerUid: string,
): T[] {
  if (type === 'newMatch') {
    return subscriptions.filter((subscription) => subscription.uid !== match.createdBy);
  }
  const votingPlayers = new Set(getVotingPlayerIds(match));
  return subscriptions.filter(
    (subscription) => subscription.uid !== callerUid && votingPlayers.has(subscription.uid),
  );
}

export function buildPushNotification(
  type: PushNotificationType,
  match: MatchRecord,
): PushNotificationContent {
  if (type === 'newMatch') {
    return {
      title: 'Nuova partita Brotherhood',
      body: `${match.createdByName} ha organizzato una partita ${match.mode}: ${match.dateLabel}, ore ${match.time} · ${match.location}. Conferma la presenza!`,
      url: '/?view=matches',
      tag: `flegrea-match-new-${match.id}`,
    };
  }

  const score =
    match.mode === '8v8'
      ? `Brotherhood ${match.score.teamA}-${match.score.teamB} Esterni`
      : `Bianchi ${match.score.teamA}-${match.score.teamB} Neri`;
  return {
    title: 'Pagelle aperte',
    body: `${score}. È il momento di votare i compagni della partita di ${match.dateLabel.toLowerCase()}.`,
    url: '/?view=voting',
    tag: `flegrea-match-voting-${match.id}`,
  };
}
