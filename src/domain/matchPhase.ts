import { getDerivedMatchState } from './matchState.js';
import { checkResultGoals, deriveTeamAssignments, isResultEntered } from './resultGoals.js';
import { getPlayedPlayerIds } from './selection.js';
import type { MatchRecord, Player } from './types.js';
import { isEffectivelyCompleted, isVotingOpen } from './voting.js';

/**
 * Fase unica del flusso partita, derivata senza nuovi stati Firestore.
 * Home, Partite, dettaglio e Admin devono mostrare questa fase e una
 * sola prossima azione per ruolo, invece di etichette ricostruite.
 */
export type MatchPhaseKind =
  | 'toPlay'
  | 'inProgress'
  | 'resultToEnter'
  | 'goalsToDeclare'
  | 'readyForVoting'
  | 'votingOpen'
  | 'completed';

export type MatchNextActionKind =
  | 'confirmPresence'
  | 'formation'
  | 'enterResult'
  | 'declareGoals'
  | 'waitDeclarations'
  | 'openVoting'
  | 'vote'
  | 'waitVoting'
  | 'viewPagelle'
  | 'none';

export interface MatchPhase {
  kind: MatchPhaseKind;
  label: string;
  nextAction: MatchNextActionKind;
  nextActionLabel: string;
  declarationDeadlineAtMs?: number;
  declarationsExpired: boolean;
  autoZeroPlayerIds: string[];
}

export interface MatchPhaseViewer {
  uid?: string | null;
  isAdmin?: boolean;
}

export function getMatchPhase(
  match: MatchRecord,
  players: readonly Player[] = [],
  viewer: MatchPhaseViewer = {},
  nowMs: number = Date.now(),
): MatchPhase {
  const state = getDerivedMatchState(match, nowMs);
  const playedIds = getPlayedPlayerIds(match);
  const iPlayed = Boolean(viewer.uid && playedIds.includes(viewer.uid));
  const canEnterResult = Boolean(
    viewer.isAdmin || (viewer.uid && match.createdBy === viewer.uid),
  );

  if (isEffectivelyCompleted(match, nowMs)) {
    return {
      kind: 'completed',
      label: 'Conclusa',
      nextAction: 'viewPagelle',
      nextActionLabel: 'Vedi pagelle e MVP',
      declarationsExpired: false,
      autoZeroPlayerIds: [],
    };
  }
  if (isVotingOpen(match, nowMs)) {
    const alreadyVoted = Boolean(
      viewer.uid && (match.completeVoterIds ?? []).includes(viewer.uid),
    );
    return {
      kind: 'votingOpen',
      label: 'Pagelle aperte',
      nextAction: iPlayed && !alreadyVoted ? 'vote' : 'waitVoting',
      nextActionLabel:
        iPlayed && !alreadyVoted
          ? 'Vota i compagni'
          : alreadyVoted
            ? 'Hai votato: puoi modificare fino a scadenza'
            : 'Pagelle in corso',
      declarationsExpired: false,
      autoZeroPlayerIds: [],
    };
  }
  if (!state.isEnded) {
    const inProgress = state.kind === 'inProgress';
    return {
      kind: inProgress ? 'inProgress' : 'toPlay',
      label: inProgress ? 'In corso' : 'Da giocare',
      nextAction: inProgress ? 'formation' : 'confirmPresence',
      nextActionLabel: inProgress
        ? 'Formazione libera fino a fine partita'
        : 'Conferma presenza e formazione',
      declarationsExpired: false,
      autoZeroPlayerIds: [],
    };
  }
  if (!isResultEntered(match)) {
    return {
      kind: 'resultToEnter',
      label: 'Risultato da segnare',
      nextAction: canEnterResult ? 'enterResult' : 'none',
      nextActionLabel: canEnterResult
        ? 'Segna risultato e chi ha giocato'
        : 'In attesa del risultato',
      declarationsExpired: false,
      autoZeroPlayerIds: [],
    };
  }

  const playedPlayers = playedIds
    .map((id) => players.find((player) => player.id === id))
    .filter((player): player is Player => Boolean(player));
  const assignments =
    match.teamAssignments && Object.keys(match.teamAssignments).length > 0
      ? match.teamAssignments
      : deriveTeamAssignments(match, playedPlayers);
  const check = checkResultGoals(
    match,
    assignments,
    (id) => players.find((player) => player.id === id)?.name ?? 'Un giocante',
    nowMs,
  );
  const base = {
    declarationDeadlineAtMs: check.declarationDeadlineAtMs,
    declarationsExpired: check.declarationsExpired,
    autoZeroPlayerIds: check.autoZeroPlayerIds,
  };
  if (check.readyToOpenVoting) {
    return {
      ...base,
      kind: 'readyForVoting',
      label: 'Pronta per le pagelle',
      nextAction: viewer.isAdmin ? 'openVoting' : 'none',
      nextActionLabel: viewer.isAdmin
        ? 'Apri le pagelle'
        : 'Tabellino pronto: admin apre le pagelle',
    };
  }
  const iMustDeclare = Boolean(
    viewer.uid && check.missingPlayerIds.includes(viewer.uid),
  );
  return {
    ...base,
    kind: 'goalsToDeclare',
    label: 'Gol da dichiarare',
    nextAction: iMustDeclare ? 'declareGoals' : 'waitDeclarations',
    nextActionLabel: iMustDeclare
      ? 'Dichiara gol e autogol'
      : check.blockers[0] ?? 'In attesa delle dichiarazioni',
  };
}
