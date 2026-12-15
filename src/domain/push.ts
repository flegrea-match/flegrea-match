import { getPlayedPlayerIds } from './selection.js';
import type { MatchPoll, MatchRecord } from './types.js';

/**
 * Push mirate Brotherhood: solo eventi utili, destinatari derivati
 * server-side e dedupe per versione dell'evento. Niente promemoria.
 */
export type PushNotificationType =
  | 'newMatch'
  | 'matchUpdated'
  | 'votingOpen'
  | 'votingClosed'
  | 'resultEntered'
  | 'tabellinoReady'
  | 'newPoll'
  | 'pollClosed'
  | 'rideRequested'
  | 'rideBroadcastRequested'
  | 'rideAccepted'
  | 'rideRejected'
  | 'rideConfirmed';

export type PushEventInput =
  | {
      type:
        | 'newMatch'
        | 'matchUpdated'
        | 'votingOpen'
        | 'votingClosed'
        | 'resultEntered'
        | 'tabellinoReady';
      matchId: string;
    }
  | { type: 'newPoll' | 'pollClosed'; pollId: string }
  | {
      type:
        | 'rideRequested'
        | 'rideBroadcastRequested'
        | 'rideAccepted'
        | 'rideRejected'
        | 'rideConfirmed';
      pollId: string;
      passengerUid: string;
    };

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

export function getVotingPlayerIds(
  match: Pick<MatchRecord, 'attendance' | 'playedPlayerIds' | 'selectedPlayerIds'>,
): string[] {
  return getPlayedPlayerIds(match);
}

export function selectPushRecipients<T extends PushSubscriptionOwner>(
  subscriptions: T[],
  type:
    | 'newMatch'
    | 'matchUpdated'
    | 'votingOpen'
    | 'votingClosed'
    | 'resultEntered'
    | 'tabellinoReady',
  match: Pick<MatchRecord, 'createdBy' | 'attendance' | 'playedPlayerIds' | 'selectedPlayerIds'>,
  callerUid: string,
  adminUid?: string,
): T[] {
  if (type === 'newMatch') {
    return subscriptions.filter((subscription) => subscription.uid !== match.createdBy);
  }
  if (type === 'matchUpdated') {
    const confirmed = new Set(match.attendance.in);
    return subscriptions.filter(
      (subscription) => subscription.uid !== callerUid && confirmed.has(subscription.uid),
    );
  }
  if (type === 'tabellinoReady') {
    return adminUid
      ? subscriptions.filter(
          (subscription) =>
            subscription.uid === adminUid && subscription.uid !== callerUid,
        )
      : [];
  }
  const votingPlayers = new Set(getVotingPlayerIds(match));
  return subscriptions.filter(
    (subscription) => subscription.uid !== callerUid && votingPlayers.has(subscription.uid),
  );
}

export function selectPushRecipientsByUid<T extends PushSubscriptionOwner>(
  subscriptions: T[],
  recipientUids: Iterable<string>,
  excludeUid?: string,
): T[] {
  const recipients = new Set(recipientUids);
  return subscriptions.filter(
    (subscription) => subscription.uid !== excludeUid && recipients.has(subscription.uid),
  );
}

export function selectAllPushRecipientsExcept<T extends PushSubscriptionOwner>(
  subscriptions: T[],
  excludeUid: string,
): T[] {
  return subscriptions.filter((subscription) => subscription.uid !== excludeUid);
}

function scoreText(match: MatchRecord): string {
  return match.mode === '8v8'
    ? `Brotherhood ${match.score.teamA}-${match.score.teamB} Esterni`
    : `Bianchi ${match.score.teamA}-${match.score.teamB} Neri`;
}

export function buildPushNotification(
  type:
    | 'newMatch'
    | 'matchUpdated'
    | 'votingOpen'
    | 'votingClosed'
    | 'resultEntered'
    | 'tabellinoReady',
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
  if (type === 'matchUpdated') {
    return {
      title: 'Partita aggiornata',
      body: `Nuovi dettagli: ${match.dateLabel}, ore ${match.time} · ${match.location}. Controlla la partita.`,
      url: '/?view=matches',
      tag: `flegrea-match-updated-${match.id}`,
    };
  }
  if (type === 'resultEntered') {
    return {
      title: 'Risultato inserito',
      body: `${scoreText(match)}. Dichiara i tuoi gol e autogol entro 12 ore: dopo valgono 0 automatico.`,
      url: '/?view=matches',
      tag: `flegrea-match-result-${match.id}`,
    };
  }
  if (type === 'tabellinoReady') {
    return {
      title: 'Tabellino pronto',
      body: `${scoreText(match)}. Dichiarazioni e somme sono a posto: apri le pagelle.`,
      url: '/?view=matches',
      tag: `flegrea-match-tabellino-${match.id}`,
    };
  }
  if (type === 'votingClosed') {
    return {
      title: 'Pagelle chiuse',
      body: `${scoreText(match)}. Pagelle finalizzate: medie, MVP e fantavoti rivelati. I voti mancanti valgono 6.`,
      url: '/?view=pagelle',
      tag: `flegrea-match-voting-closed-${match.id}`,
    };
  }
  return {
    title: 'Pagelle aperte',
    body: `${scoreText(match)}. È il momento di votare i compagni della partita di ${match.dateLabel.toLowerCase()}.`,
    url: '/?view=voting',
    tag: `flegrea-match-voting-${match.id}`,
  };
}

export function buildPollPushNotification(
  type: 'newPoll' | 'pollClosed',
  poll: Pick<MatchPoll, 'id' | 'question' | 'kind'>,
  resultSummary = '',
): PushNotificationContent {
  if (type === 'newPoll') {
    return {
      title: poll.kind === 'carpool' ? 'Passaggi in auto' : 'Nuovo sondaggio Brotherhood',
      body: poll.question,
      url: '/?view=polls',
      tag: `flegrea-match-poll-${poll.id}`,
    };
  }
  return {
    title: 'Sondaggio chiuso',
    body: resultSummary || `Risultato disponibile: ${poll.question}`,
    url: '/?view=polls',
    tag: `flegrea-match-poll-closed-${poll.id}`,
  };
}

export function buildRidePushNotification(
  type:
    | 'rideRequested'
    | 'rideBroadcastRequested'
    | 'rideAccepted'
    | 'rideRejected'
    | 'rideConfirmed',
  {
    pollId,
    passengerName,
    driverName,
    matchLabel,
    broadcast = false,
  }: {
    pollId: string;
    passengerName: string;
    driverName: string;
    matchLabel?: string;
    broadcast?: boolean;
  },
): PushNotificationContent {
  const context = matchLabel ? ` per ${matchLabel}` : '';
  if (type === 'rideRequested') {
    return {
      title: 'Richiesta di passaggio',
      body: `${passengerName} ti ha chiesto un passaggio in auto${context}. Accetta o rifiuta in app.`,
      url: '/?view=polls',
      tag: `flegrea-match-ride-request-${pollId}`,
    };
  }
  if (type === 'rideBroadcastRequested') {
    return {
      title: 'Chi dà un passaggio? 🚗',
      body: `${passengerName} cerca un passaggio in auto${context}. Puoi darglielo tu? Accetta o rifiuta in app.`,
      url: '/?view=polls',
      tag: `flegrea-match-ride-broadcast-${pollId}`,
    };
  }
  if (type === 'rideConfirmed') {
    return {
      title: 'Passaggio confermato 🚗',
      body: `${passengerName} ha scelto te per il passaggio in auto${context}.`,
      url: '/?view=polls',
      tag: `flegrea-match-ride-confirmed-${pollId}`,
    };
  }
  if (type === 'rideAccepted') {
    return {
      title: 'Passaggio accettato 🚗',
      body: broadcast
        ? `${driverName} si è offerto di darti un passaggio in auto${context}. Sceglilo in app per confermare.`
        : `${driverName} ti ha accettato in auto${context}.`,
      url: '/?view=polls',
      tag: `flegrea-match-ride-accepted-${pollId}`,
    };
  }
  return {
    title: 'Passaggio rifiutato',
    body: `${driverName} non può darti un passaggio${context}. Puoi chiedere a un altro autista.`,
    url: '/?view=polls',
    tag: `flegrea-match-ride-rejected-${pollId}`,
  };
}
