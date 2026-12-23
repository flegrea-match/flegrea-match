import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  getDoc,
  limit,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  Timestamp,
  writeBatch,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Transaction,
  type WriteBatch,
} from 'firebase/firestore';
import {
  AVATAR_PRESETS,
  avatarOccupiedMessage,
  avatarPresetFromUrl,
  planAvatarClaimChange,
  type AvatarClaim,
  type AvatarPreset,
} from '../../domain/avatars';
import { AVATAR_GRADIENTS, ROLES } from '../../domain/constants';
import { getDerivedMatchState, getMatchStartTime, getNearestMatch } from '../../domain/matchState';
import {
  canCorrectAllGoals,
  canDeleteMatch,
  canEditMatch,
  canEnterResult,
  canManageMatchOperations,
  canManageVoting,
  canMoveRegisteredPlayer,
  isAdminEmail,
  validateMatchEdit,
} from '../../domain/matchManagement';
import {
  checkResultGoals,
  guestIdsForMatch,
  validateOwnGoalCount,
  validateOwnGoals,
  validateScore,
} from '../../domain/resultGoals';
import {
  getMatchFormations,
  getPitchSlot,
  guestIndexFromId,
  isEightFormation,
  isFiveFormation,
  isGuestId,
  isPitchSlotExplicitlyOccupied,
  isRole,
  nextGuestSlotOverrides,
  nextRoleOverrides,
  nextSlotOverrides,
  pitchSlotIdentity,
  pruneGuestSlotOverrides,
  remapSlotOverridesForFormationChange,
  type MatchFormationSource,
  type PitchTeam,
} from '../../domain/matchRoles';
import {
  adminInsertAttendance,
  adminRemoveAttendance,
  getMemberCapacity,
  getPlayedPlayerIds,
  nextAttendance,
  selectedFromAttendance,
} from '../../domain/selection';
import {
  canAdminChangeMatchFormat,
  validateAdminMatchCorrection,
  validateAdminProfilePatch,
} from '../../domain/admin';
import {
  buildPollDocumentData,
  deterministicPollId,
  isSamePollSlot,
  isPollExpired,
  pollKindOf,
  validateCarpoolPollInput,
  validatePollInput,
  validateYesNoPollInput,
} from '../../domain/polls';
import { canChooseBroadcastDriver, canRequestRide, canRespondToBroadcast } from '../../domain/carpool';
import { validateGoalkeeperDeclaration } from '../../domain/goalkeeper';
import {
  canAdminDeleteMember,
  cleanFutureMatchForDeletedMember,
  cleanGroupMemberIds,
  cleanOpenPollVotesForDeletedMember,
  cleanRideRequestForDeletedMember,
} from '../../domain/memberDeletion';
import {
  completeVoterIdsFromVotes,
  computeFinalMatchVotes,
  isVotingExpired,
  submittedVoterIds,
  votingDeadlineFromHours,
} from '../../domain/voting';
import { canEditYoutubeLinks, sanitizeYoutubeLinks } from '../../domain/youtubeLinks';
import { sanitizeAwardChoices } from '../../domain/awardVotes';
import { normalizeInitialMatchSetup } from '../../domain/createMatchSetup';
import {
  buildStoredSimulationResult,
  simulationResultDocumentId,
  validateStoredSimulationResultPayload,
  type StoredSimulationResult,
} from '../../domain/simulationStats';
import {
  PENALTY_ZONES,
  SIMULATION_SLOTS,
  autoInteractiveChoice,
  interactiveChoicesForKind,
  normalizeSimulatorStats,
  penaltyKeeperDiveZone,
  planInteractiveMoments,
  simulateMatch,
  type InteractiveChoiceId,
  type InteractiveDecision,
  type SimulationSlot,
  type SimulatorPlayer,
} from '../../domain/matchSimulator';
import {
  SIMULATION_DISCONNECT_CLAIM_MS,
  SIMULATION_ONLINE_START_DELAY_MS,
  SIMULATION_PENALTY_SHOOTOUT_CHOICE_MS,
  SIMULATION_PICK_MS,
  SIMULATION_ROOM_TTL_MS,
  bestAutoPick,
  expectedTurnUid,
  isActiveSimulationRoom,
  nextSlotForSide,
  onlineInteractivePlayback,
  picksForSide,
  simulationRoomResultId,
  simulationRoomRunId,
  simulationRoomSeed,
  simulationRoomSide,
  validateSimulationRoomPicks,
  type PenaltyShootoutDecision,
  type SimulationRoom,
  type SimulationRoomPick,
  type SimulationRoomStatus,
} from '../../domain/simulationRooms';
import {
  SIMULATION_TOURNAMENT_ACTIVE_TTL_MS,
  SIMULATION_TOURNAMENT_LOBBY_TTL_MS,
  SIMULATION_TOURNAMENT_SIZE,
  createSimulationTournamentBracket,
  isActiveSimulationTournament,
  isSimulationTournamentExpired,
  isTournamentMatchPlayable,
  resolveInteractivePenaltyShootout,
  simulationTournamentRoomId,
  simulationTournamentSeed,
  syncSimulationTournamentRoom,
  tournamentMatchOpponentUid,
  withdrawFromSimulationTournament,
  type SimulationTournament,
  type SimulationTournamentMatch,
  type SimulationTournamentMatchStatus,
  type SimulationTournamentStage,
  type SimulationTournamentStatus,
} from '../../domain/simulationTournaments';
import { getCardRatingPromptState } from '../../domain/cardRatingPrompt';
import {
  TEST_ACCOUNT_READ_ONLY_MESSAGE,
  isPlayableMember,
  isTestAccountEmail,
  isTestAccountProfile,
} from '../../domain/testAccount';
import {
  buildBackup,
  serializeBackupDocument,
  shouldIncludeMatchVotes,
  type BackupDocument,
} from '../../domain/backup';
import type {
  CarDriver,
  MatchAttendance,
  MatchMode,
  MatchPoll,
  PollOption,
  MatchRecord,
  MatchStatus,
  Player,
  RideRequest,
  Role,
  TeamSide,
  UserProfile,
} from '../../domain/types';
import { getFirebaseAuth, getFirebaseDb } from '../firebase/client';
import type { BalancedTeamsProposal } from '../../domain/balancedTeams';
import {
  canRateCard,
  cardRatingId,
  validateCardRatingValues,
  validateCardStars,
  type CardRating,
} from '../../domain/playerCard';
import type {
  AdminDeleteMemberSummary,
  Repositories,
  Unsubscribe,
} from './ports';

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error('Errore imprevisto. Riprova.');
}

function authErrorMessage(error: unknown): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const messages: Record<string, string> = {
    'auth/invalid-email': 'Inserisci un indirizzo email valido.',
    'auth/invalid-credential': 'Email o password non corretti.',
    'auth/wrong-password': 'Email o password non corretti.',
    'auth/user-not-found': 'Email o password non corretti.',
    'auth/user-disabled': 'Questo account è stato disabilitato. Contatta l’amministratore.',
    'auth/too-many-requests': 'Troppi tentativi. Aspetta qualche minuto e riprova.',
    'auth/network-request-failed': 'Connessione non disponibile. Controlla la rete e riprova.',
    'auth/missing-password': 'Inserisci la password.',
  };
  return new Error(messages[code] ?? 'Accesso non riuscito. Controlla i dati e riprova.');
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function matchIsEnded(data: DocumentData): boolean {
  const status: MatchStatus =
    data.status === 'voting' || data.status === 'completed' ? data.status : 'scheduled';
  return getDerivedMatchState({
    isoDate: stringValue(data.isoDate),
    time: stringValue(data.time, '00:00'),
    status,
  }).isEnded;
}

function numberValue(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function roleRecord(value: unknown): Record<string, Role> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, Role] => isRole(entry[1]),
    ),
  );
}

function formationsFromData(data: DocumentData): MatchFormationSource {
  return {
    whiteFormation: isFiveFormation(data.whiteFormation) ? data.whiteFormation : undefined,
    blackFormation: isFiveFormation(data.blackFormation) ? data.blackFormation : undefined,
    brotherhoodFormation: isEightFormation(data.brotherhoodFormation)
      ? data.brotherhoodFormation
      : undefined,
  };
}

function slotRecord(
  value: unknown,
  mode: MatchMode,
  formations?: MatchFormationSource,
): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([id, slotId]) => {
      const slot = typeof slotId === 'string' ? getPitchSlot(mode, slotId, formations) : null;
      return slot ? [[id, slot.id]] : [];
    }),
  );
}

function guestSlotRecord(
  value: unknown,
  mode: MatchMode,
  formations?: MatchFormationSource,
): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([id, slotId]) => {
      const slot =
        isGuestId(id) && typeof slotId === 'string'
          ? getPitchSlot(mode, slotId, formations)
          : null;
      return slot ? [[id, slot.id]] : [];
    }),
  );
}

async function currentActor(
  options: { allowTestAccount?: boolean } = {},
): Promise<{ uid: string; email: string }> {
  const auth = await getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Sessione scaduta: accedi di nuovo.');
  const email = user.email ?? '';
  // FlegreaTester può solo navigare/vedere e registrare lastSeenAt:
  // ogni altra azione repository partecipativa/admin è bloccata qui,
  // oltre che in UI e nelle regole Firestore.
  if (!options.allowTestAccount && isTestAccountEmail(email)) {
    throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
  }
  return { uid: user.uid, email };
}

function isTestProfileData(data: DocumentData | undefined): boolean {
  return Boolean(
    data &&
      (data.isTestAccount === true || isTestAccountEmail(stringValue(data.email))),
  );
}

/** Blocca inserimento/voto/selezione dell'account test da parte di altri/admin. */
async function assertNoTestAccountUids(
  uids: Iterable<string>,
  action = 'usare FlegreaTester come giocatore',
): Promise<void> {
  const unique = [...new Set([...uids].filter(Boolean))];
  if (unique.length === 0) return;
  const db = getFirebaseDb();
  const snapshots = await Promise.all(
    unique.map((uid) => getDoc(doc(db, 'users', uid))),
  );
  if (snapshots.some((snapshot) => snapshot.exists() && isTestProfileData(snapshot.data()))) {
    throw new Error(`Account test in sola lettura: non puoi ${action}.`);
  }
}

function matchManagerSource(data: DocumentData): { createdBy: string; status: MatchStatus } {
  return {
    createdBy: stringValue(data.createdBy),
    status:
      data.status === 'voting' || data.status === 'completed' ? data.status : 'scheduled',
  };
}

function assertCanManageMatch(
  data: DocumentData,
  actor: { uid: string; email: string },
  action: string,
): void {
  if (!canManageMatchOperations(matchManagerSource(data), actor.uid, actor.email)) {
    throw new Error(`Solo chi ha creato la partita o l’admin può ${action}.`);
  }
}

function numberRecord(value: unknown): Record<string, number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === 'number' && Number.isFinite(entry[1]),
    ),
  );
}

function goalkeeperMapsFromInput(
  savesInput: Record<string, number> | undefined,
  penaltySavesInput: Record<string, number> | undefined,
  playedPlayerIds: readonly string[],
  existingSaves: Record<string, number>,
  existingPenaltySaves: Record<string, number>,
): { savesByUser: Record<string, number>; penaltySavesByUser: Record<string, number> } {
  const build = (
    input: Record<string, number> | undefined,
    existing: Record<string, number>,
    label: string,
  ): Record<string, number> => {
    const source = input ?? existing;
    const entries = Object.entries(source).filter(([id]) => playedPlayerIds.includes(id));
    if (entries.length > 2) {
      throw new Error(`Le ${label} valgono solo per i portieri fissi in porta (massimo due per partita).`);
    }
    return Object.fromEntries(
      entries.map(([id, value]) => {
        if (!Number.isInteger(value) || value < 0 || value > 99) {
          throw new Error(`Le ${label} devono essere un numero tra 0 e 99.`);
        }
        return [id, value];
      }),
    );
  };
  return {
    savesByUser: build(savesInput, existingSaves, 'parate clamorose'),
    penaltySavesByUser: build(penaltySavesInput, existingPenaltySaves, 'rigori parati'),
  };
}

function teamRecord(value: unknown): Record<string, TeamSide> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, TeamSide] => entry[1] === 'teamA' || entry[1] === 'teamB',
    ),
  );
}

function resultCheckFromData(data: DocumentData) {
  const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
  const status: MatchStatus =
    data.status === 'voting' || data.status === 'completed' ? data.status : 'scheduled';
  const score =
    typeof data.score === 'object' && data.score !== null && !Array.isArray(data.score)
      ? (data.score as Record<string, unknown>)
      : {};
  return checkResultGoals(
    {
      mode,
      status,
      attendance: mapAttendance(data.attendance),
      playedPlayerIds: Array.isArray(data.playedPlayerIds)
        ? stringArray(data.playedPlayerIds)
        : undefined,
      selectedPlayerIds: Array.isArray(data.selectedPlayerIds)
        ? stringArray(data.selectedPlayerIds)
        : undefined,
      guestCount: Math.min(5, Math.max(0, numberValue(data.guestCount))),
      score: { teamA: numberValue(score.teamA), teamB: numberValue(score.teamB) },
      goalsByUser: numberRecord(data.goalsByUser),
      ownGoalsByUser: numberRecord(data.ownGoalsByUser),
      guestGoalsByGuest: numberRecord(data.guestGoalsByGuest),
      guestOwnGoalsByGuest: numberRecord(data.guestOwnGoalsByGuest),
      teamAssignments: teamRecord(data.teamAssignments),
      resultEntered: data.resultEntered === true,
      resultEnteredAtMs: timestampMs(data.resultEnteredAt),
      goalDeclarationPlayerIds: stringArray(data.goalDeclarationPlayerIds),
    },
    teamRecord(data.teamAssignments),
  );
}

function mapProfile(uid: string, data: DocumentData): UserProfile {
  const favoriteRoles = stringArray(data.favoriteRoles).filter((role): role is Role =>
    (ROLES as readonly string[]).includes(role),
  );
  const email = stringValue(data.email);
  const isTestAccount = data.isTestAccount === true || isTestAccountEmail(email);
  return {
    uid,
    name: stringValue(data.name),
    email,
    groupId: stringValue(data.groupId, 'brotherhood'),
    jerseyNumber: numberValue(data.jerseyNumber),
    favoriteRoles: favoriteRoles.length > 0 ? favoriteRoles : ['CEN'],
    // Tester sempre avatar iniziale: nessun claim campione occupato.
    avatarUrl: isTestAccount ? '' : stringValue(data.avatarUrl),
    avatarGradient: stringValue(data.avatarGradient, AVATAR_GRADIENTS[0]),
    isProfileCompleted: data.isProfileCompleted === true,
    suspended: data.suspended === true,
    isFixedGoalkeeper: isTestAccount ? false : data.isFixedGoalkeeper === true,
    isTestAccount,
    lastSeenAtMs: timestampMs(data.lastSeenAt),
  };
}

function mapAvatarClaim(snapshot: QueryDocumentSnapshot<DocumentData>): AvatarClaim {
  const data = snapshot.data();
  return {
    presetId: snapshot.id,
    uid: stringValue(data.uid),
    avatarUrl: stringValue(data.avatarUrl),
  };
}

function avatarOccupiedError(preset: AvatarPreset): Error & { code: string } {
  const error = new Error(avatarOccupiedMessage(preset)) as Error & { code: string };
  error.name = 'AvatarOccupiedError';
  error.code = 'avatar-occupied';
  return error;
}

function mapCardRating(snapshot: QueryDocumentSnapshot<DocumentData>): CardRating | null {
  const data = snapshot.data();
  const voterUid = stringValue(data.voterUid);
  const targetUid = stringValue(data.targetUid);
  const kind = data.kind === 'goalkeeper' ? 'goalkeeper' : data.kind === 'outfield' ? 'outfield' : null;
  if (!kind || !canRateCard(voterUid, targetUid) || snapshot.id !== cardRatingId(voterUid, targetUid)) return null;
  const rawValues = typeof data.values === 'object' && data.values !== null && !Array.isArray(data.values)
    ? numberRecord(data.values) : {};
  const validated = validateCardRatingValues(kind, rawValues);
  if (!validated.ok) return null;
  // Legacy senza stelle: parametri validi, stelle assenti finché il
  // votante non completa. Coppia incompleta/invalida: stelle ignorate.
  const stars = validateCardStars({
    skillStars: typeof data.skillStars === 'number' ? data.skillStars : undefined,
    weakFootStars: typeof data.weakFootStars === 'number' ? data.weakFootStars : undefined,
  });
  return {
    id: snapshot.id, groupId: stringValue(data.groupId, 'brotherhood'), voterUid, targetUid, kind,
    values: validated.values,
    ...(stars.ok ? stars.stars : {}),
  };
}

function simulationSlotRecord(value: unknown): Record<string, SimulationSlot> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, SimulationSlot] =>
        (SIMULATION_SLOTS as readonly string[]).includes(entry[1] as string),
    ),
  );
}

function mapSimulationResult(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): StoredSimulationResult | null {
  const data = snapshot.data();
  const playerIds = stringArray(data.playerIds);
  const bianchiPlayerIds = stringArray(data.bianchiPlayerIds);
  const neriPlayerIds = stringArray(data.neriPlayerIds);
  const creatorUid = stringValue(data.creatorUid);
  const runId = stringValue(data.runId);
  const mode = data.mode === 'online' ? 'online' : 'solo';
  const roomId = stringValue(data.roomId);
  const round = numberValue(data.round);
  const expectedId =
    mode === 'online'
      ? simulationRoomResultId(roomId, round)
      : simulationResultDocumentId(creatorUid, runId);
  if (
    playerIds.length !== 10 ||
    new Set(playerIds).size !== 10 ||
    bianchiPlayerIds.length !== 5 ||
    neriPlayerIds.length !== 5 ||
    !creatorUid ||
    !runId ||
    snapshot.id !== expectedId
  ) {
    return null;
  }
  return {
    id: snapshot.id,
    groupId: stringValue(data.groupId, 'brotherhood'),
    creatorUid,
    runId,
    mode,
    roomId,
    hostUid: stringValue(data.hostUid, creatorUid),
    guestUid: stringValue(data.guestUid),
    winnerUid: stringValue(data.winnerUid),
    round,
    seed: numberValue(data.seed),
    scoreBianchi: numberValue(data.scoreBianchi),
    scoreNeri: numberValue(data.scoreNeri),
    bianchiPlayerIds,
    neriPlayerIds,
    playerIds,
    slotsByPlayer: simulationSlotRecord(data.slotsByPlayer),
    goalsByPlayer: numberRecord(data.goalsByPlayer),
    ownGoalsByPlayer: numberRecord(data.ownGoalsByPlayer),
    savesByPlayer: numberRecord(data.savesByPlayer),
    spectacularSavesByPlayer: numberRecord(data.spectacularSavesByPlayer),
    votesByPlayer: numberRecord(data.votesByPlayer),
    fantavotiByPlayer: numberRecord(data.fantavotiByPlayer),
    injuredPlayerIds: stringArray(data.injuredPlayerIds),
    interactiveDecisions: stringArray(data.interactiveDecisions),
    mvpPlayerId: stringValue(data.mvpPlayerId),
    draftBianchiOverall: numberValue(data.draftBianchiOverall),
    draftBianchiChemistry: numberValue(data.draftBianchiChemistry),
    draftNeriOverall: numberValue(data.draftNeriOverall),
    draftNeriChemistry: numberValue(data.draftNeriChemistry),
    createdAtMs: timestampMs(data.createdAt),
  };
}

const SIMULATION_ROOM_STATUSES: SimulationRoomStatus[] = [
  'open', 'ready', 'draft', 'live', 'finished', 'cancelled', 'expired', 'abandoned',
];

function validSnapshotStars(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 5
    && Number.isInteger(value * 2)
    ? value
    : null;
}

function mapSimulatorPlayer(value: unknown): SimulatorPlayer | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const id = stringValue(data.id);
  const name = stringValue(data.name);
  const role = isRole(data.role) ? data.role : null;
  if (!id || !name || !role) return null;
  const overall = Math.min(99, Math.max(40, Math.round(numberValue(data.overall, 65))));
  return {
    id,
    name,
    role,
    favoriteRoles: stringArray(data.favoriteRoles).filter(isRole),
    isFixedGoalkeeper: data.isFixedGoalkeeper === true,
    overall,
    provisional: data.provisional === true,
    skillStars: validSnapshotStars(data.skillStars),
    weakFootStars: validSnapshotStars(data.weakFootStars),
    // Snapshot legacy online/torneo: completa RIF/POS/PRE (e gli altri
    // parametri affini) anche se la carta salvata era da movimento.
    stats: normalizeSimulatorStats(numberRecord(data.stats), overall),
  };
}

function mapSimulationRoomPick(value: unknown): SimulationRoomPick | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const slot = (SIMULATION_SLOTS as readonly string[]).includes(stringValue(data.slot))
    ? (stringValue(data.slot) as SimulationSlot)
    : null;
  const side = data.side === 'bianchi' || data.side === 'neri' ? data.side : null;
  const uid = stringValue(data.uid);
  const playerId = stringValue(data.playerId);
  if (!uid || !playerId || !slot || !side) return null;
  return { uid, side, slot, playerId, auto: data.auto === true };
}


const INTERACTIVE_CHOICE_IDS: InteractiveChoiceId[] = [
  'shoot', 'pass', 'dribble', 'press', 'delay', 'slide', 'rush', 'stay', 'guess',
  ...PENALTY_ZONES,
];

function mapInteractiveDecision(value: unknown): InteractiveDecision | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const momentId = stringValue(data.momentId);
  const choiceId = INTERACTIVE_CHOICE_IDS.includes(data.choiceId as InteractiveChoiceId)
    ? (data.choiceId as InteractiveChoiceId)
    : null;
  if (!momentId || !choiceId) return null;
  const source = ['manual', 'timeout', 'opponent', 'skipped', 'automatic'].includes(
    data.source as string,
  )
    ? (data.source as InteractiveDecision['source'])
    : data.auto === true
      ? 'automatic'
      : 'manual';
  return {
    momentId,
    choiceId,
    auto: data.auto === true,
    source,
    playerId: stringValue(data.playerId) || undefined,
    uid: stringValue(data.uid) || undefined,
    decidedAtMs: timestampMs(data.decidedAt) ?? (numberValue(data.decidedAtMs) || undefined),
  };
}

function mapPenaltyShootoutDecision(value: unknown): PenaltyShootoutDecision | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const uid = stringValue(data.uid);
  const side = data.side === 'bianchi' || data.side === 'neri' ? data.side : null;
  const choiceId = PENALTY_ZONES.includes(data.choiceId as InteractiveChoiceId)
    ? (data.choiceId as InteractiveChoiceId)
    : null;
  const playerId = stringValue(data.playerId);
  if (!uid || !side || !choiceId || !playerId) return null;
  return {
    index: Math.max(0, Math.round(numberValue(data.index))),
    uid,
    side,
    choiceId,
    role: data.role === 'keeper' ? 'keeper' : data.role === 'shooter' ? 'shooter' : undefined,
    playerId,
    auto: data.auto === true,
    decidedAtMs: timestampMs(data.decidedAt) ?? (numberValue(data.decidedAtMs) || undefined),
  };
}

function mapSimulationRoom(
  snapshot: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData },
): SimulationRoom | null {
  const data = snapshot.data();
  const status = SIMULATION_ROOM_STATUSES.includes(data.status as SimulationRoomStatus)
    ? (data.status as SimulationRoomStatus)
    : null;
  const hostUid = stringValue(data.hostUid);
  const poolPlayers = Array.isArray(data.poolPlayers)
    ? data.poolPlayers.flatMap((item) => {
        const player = mapSimulatorPlayer(item);
        return player ? [player] : [];
      })
    : [];
  const poolPlayerIds = stringArray(data.poolPlayerIds);
  if (!status || !hostUid || poolPlayers.length !== 10 || poolPlayerIds.length !== 10) return null;
  const picks = Array.isArray(data.picks)
    ? data.picks.flatMap((item) => {
        const pick = mapSimulationRoomPick(item);
        return pick ? [pick] : [];
      })
    : [];
  return {
    id: snapshot.id,
    groupId: stringValue(data.groupId, 'brotherhood'),
    hostUid,
    guestUid: stringValue(data.guestUid),
    participantIds: stringArray(data.participantIds),
    status,
    poolPlayerIds,
    poolPlayers,
    hostReady: data.hostReady === true,
    guestReady: data.guestReady === true,
    turnUid: stringValue(data.turnUid),
    picks,
    interactiveDecisions: Array.isArray(data.interactiveDecisions)
      ? data.interactiveDecisions.flatMap((item) => {
          const decision = mapInteractiveDecision(item);
          return decision ? [decision] : [];
        })
      : [],
    penaltyShootoutDecisions: Array.isArray(data.penaltyShootoutDecisions)
      ? data.penaltyShootoutDecisions.flatMap((item) => {
          const decision = mapPenaltyShootoutDecision(item);
          return decision ? [decision] : [];
        })
      : [],
    penaltyShootoutWinnerUid: stringValue(data.penaltyShootoutWinnerUid),
    penaltyScoreBianchi: numberValue(data.penaltyScoreBianchi),
    penaltyScoreNeri: numberValue(data.penaltyScoreNeri),
    seed: numberValue(data.seed),
    runId: stringValue(data.runId),
    round: Math.max(1, Math.round(numberValue(data.round, 1))),
    scoreBianchi: numberValue(data.scoreBianchi),
    scoreNeri: numberValue(data.scoreNeri),
    winnerUid: stringValue(data.winnerUid),
    resultId: stringValue(data.resultId),
    abandonedBy: stringValue(data.abandonedBy),
    hostRematchReady: data.hostRematchReady === true,
    guestRematchReady: data.guestRematchReady === true,
    tournamentId: stringValue(data.tournamentId),
    tournamentMatchId: stringValue(data.tournamentMatchId),
    createdAtMs: timestampMs(data.createdAt),
    updatedAtMs: timestampMs(data.updatedAt),
    expiresAtMs: timestampMs(data.expiresAt),
    turnDeadlineAtMs: timestampMs(data.turnDeadlineAt),
    startAtMs: timestampMs(data.startAt),
    hostLastSeenAtMs: timestampMs(data.hostLastSeenAt),
    guestLastSeenAtMs: timestampMs(data.guestLastSeenAt),
  };
}

function simulationRoomData(room: SimulationRoom): Record<string, unknown> {
  return {
    groupId: room.groupId,
    hostUid: room.hostUid,
    guestUid: room.guestUid,
    participantIds: room.participantIds,
    status: room.status,
    poolPlayerIds: room.poolPlayerIds,
    poolPlayers: room.poolPlayers.map((player) => ({
      id: player.id,
      name: player.name,
      role: player.role,
      favoriteRoles: player.favoriteRoles,
      isFixedGoalkeeper: player.isFixedGoalkeeper === true,
      overall: player.overall,
      provisional: player.provisional,
      skillStars: validSnapshotStars(player.skillStars),
      weakFootStars: validSnapshotStars(player.weakFootStars),
      stats: normalizeSimulatorStats(player.stats, player.overall),
    })),
    hostReady: room.hostReady,
    guestReady: room.guestReady,
    turnUid: room.turnUid,
    picks: room.picks,
    interactiveDecisions: (room.interactiveDecisions ?? []).map((decision) => ({
      momentId: decision.momentId,
      choiceId: decision.choiceId,
      auto: decision.auto === true,
      source: decision.source ?? (decision.auto ? 'automatic' : 'manual'),
      playerId: decision.playerId ?? '',
      uid: decision.uid ?? '',
      decidedAt: decision.decidedAtMs ? Timestamp.fromMillis(decision.decidedAtMs) : null,
    })),
    penaltyShootoutDecisions: (room.penaltyShootoutDecisions ?? []).map((decision) => ({
      index: decision.index,
      uid: decision.uid,
      side: decision.side,
      choiceId: decision.choiceId,
      role: decision.role ?? '',
      playerId: decision.playerId,
      auto: decision.auto === true,
      decidedAt: decision.decidedAtMs ? Timestamp.fromMillis(decision.decidedAtMs) : null,
    })),
    penaltyShootoutWinnerUid: room.penaltyShootoutWinnerUid ?? '',
    penaltyScoreBianchi: room.penaltyScoreBianchi ?? 0,
    penaltyScoreNeri: room.penaltyScoreNeri ?? 0,
    seed: room.seed,
    runId: room.runId,
    round: room.round,
    scoreBianchi: room.scoreBianchi,
    scoreNeri: room.scoreNeri,
    winnerUid: room.winnerUid,
    resultId: room.resultId,
    abandonedBy: room.abandonedBy,
    hostRematchReady: room.hostRematchReady,
    guestRematchReady: room.guestRematchReady,
    tournamentId: room.tournamentId,
    tournamentMatchId: room.tournamentMatchId,
    expiresAt: room.expiresAtMs ? Timestamp.fromMillis(room.expiresAtMs) : null,
    turnDeadlineAt: room.turnDeadlineAtMs ? Timestamp.fromMillis(room.turnDeadlineAtMs) : null,
    startAt: room.startAtMs ? Timestamp.fromMillis(room.startAtMs) : null,
    hostLastSeenAt: room.hostLastSeenAtMs ? Timestamp.fromMillis(room.hostLastSeenAtMs) : null,
    guestLastSeenAt: room.guestLastSeenAtMs ? Timestamp.fromMillis(room.guestLastSeenAtMs) : null,
    updatedAt: serverTimestamp(),
  };
}

const SIMULATION_TOURNAMENT_STATUSES: SimulationTournamentStatus[] = [
  'lobby', 'active', 'finished', 'cancelled', 'expired',
];
const SIMULATION_TOURNAMENT_STAGES: SimulationTournamentStage[] = [
  'quarter', 'semi', 'final',
];
const SIMULATION_TOURNAMENT_MATCH_STATUSES: SimulationTournamentMatchStatus[] = [
  'waiting', 'ready', 'live', 'finished', 'forfeit',
];

function mapSimulationTournamentMatch(value: unknown): SimulationTournamentMatch | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const id = stringValue(data.id);
  const stage = SIMULATION_TOURNAMENT_STAGES.includes(data.stage as SimulationTournamentStage)
    ? (data.stage as SimulationTournamentStage)
    : null;
  const status = SIMULATION_TOURNAMENT_MATCH_STATUSES.includes(
    data.status as SimulationTournamentMatchStatus,
  )
    ? (data.status as SimulationTournamentMatchStatus)
    : null;
  if (!id || !stage || !status) return null;
  return {
    id,
    stage,
    index: Math.max(1, Math.round(numberValue(data.index, 1))),
    playerAUid: stringValue(data.playerAUid),
    playerBUid: stringValue(data.playerBUid),
    roomId: stringValue(data.roomId),
    status,
    winnerUid: stringValue(data.winnerUid),
    loserUid: stringValue(data.loserUid),
    scoreA: numberValue(data.scoreA),
    scoreB: numberValue(data.scoreB),
    penaltyA: numberValue(data.penaltyA),
    penaltyB: numberValue(data.penaltyB),
    resultId: stringValue(data.resultId),
    forfeitedBy: stringValue(data.forfeitedBy),
    nextMatchId: stringValue(data.nextMatchId),
    nextSlot: data.nextSlot === 'A' || data.nextSlot === 'B' ? data.nextSlot : '',
  };
}

function mapSimulationTournament(
  snapshot: QueryDocumentSnapshot<DocumentData> | { id: string; data: () => DocumentData },
): SimulationTournament | null {
  const data = snapshot.data();
  const status = SIMULATION_TOURNAMENT_STATUSES.includes(
    data.status as SimulationTournamentStatus,
  )
    ? (data.status as SimulationTournamentStatus)
    : null;
  const hostUid = stringValue(data.hostUid);
  const poolPlayers = Array.isArray(data.poolPlayers)
    ? data.poolPlayers.flatMap((item) => {
        const player = mapSimulatorPlayer(item);
        return player ? [player] : [];
      })
    : [];
  const poolPlayerIds = stringArray(data.poolPlayerIds);
  if (!status || !hostUid || poolPlayers.length !== 10 || poolPlayerIds.length !== 10) {
    return null;
  }
  const matches = Array.isArray(data.matches)
    ? data.matches.flatMap((item) => {
        const match = mapSimulationTournamentMatch(item);
        return match ? [match] : [];
      })
    : [];
  return {
    id: snapshot.id,
    groupId: stringValue(data.groupId, 'brotherhood'),
    hostUid,
    participantIds: stringArray(data.participantIds),
    withdrawnIds: stringArray(data.withdrawnIds),
    status,
    poolPlayerIds,
    poolPlayers,
    matches,
    championUid: stringValue(data.championUid),
    seed: numberValue(data.seed),
    createdAtMs: timestampMs(data.createdAt),
    updatedAtMs: timestampMs(data.updatedAt),
    expiresAtMs: timestampMs(data.expiresAt),
    startedAtMs: timestampMs(data.startedAt),
    finishedAtMs: timestampMs(data.finishedAt),
  };
}

function simulationTournamentData(
  tournament: SimulationTournament,
): Record<string, unknown> {
  return {
    groupId: tournament.groupId,
    hostUid: tournament.hostUid,
    participantIds: tournament.participantIds,
    withdrawnIds: tournament.withdrawnIds,
    status: tournament.status,
    poolPlayerIds: tournament.poolPlayerIds,
    poolPlayers: tournament.poolPlayers.map((player) => ({
      id: player.id,
      name: player.name,
      role: player.role,
      favoriteRoles: player.favoriteRoles,
      isFixedGoalkeeper: player.isFixedGoalkeeper === true,
      overall: player.overall,
      provisional: player.provisional,
      skillStars: validSnapshotStars(player.skillStars),
      weakFootStars: validSnapshotStars(player.weakFootStars),
      stats: normalizeSimulatorStats(player.stats, player.overall),
    })),
    matches: tournament.matches,
    championUid: tournament.championUid,
    seed: tournament.seed,
    expiresAt: tournament.expiresAtMs
      ? Timestamp.fromMillis(tournament.expiresAtMs)
      : null,
    startedAt: tournament.startedAtMs
      ? Timestamp.fromMillis(tournament.startedAtMs)
      : null,
    finishedAt: tournament.finishedAtMs
      ? Timestamp.fromMillis(tournament.finishedAtMs)
      : null,
    updatedAt: serverTimestamp(),
  };
}

function tournamentParticipantStillActive(
  tournament: SimulationTournament,
  uid: string,
): boolean {
  if (!isActiveSimulationTournament(tournament)) return false;
  if (!tournament.participantIds.includes(uid)) return false;
  if (tournament.withdrawnIds.includes(uid)) return false;
  if (tournament.matches.some((match) => match.loserUid === uid)) return false;
  return true;
}

/**
 * Una partecipazione torneo attiva per utente. Puntatori di tornei
 * finiti/scaduti o di partecipanti già eliminati sono stale e vengono
 * sostituiti nella stessa transazione.
 */
async function assertNoOtherActiveTournament(
  transaction: Transaction,
  uid: string,
  exceptTournamentId = '',
): Promise<void> {
  const db = getFirebaseDb();
  const pointerRef = doc(db, 'simulationTournamentMembers', uid);
  const pointer = await transaction.get(pointerRef);
  if (!pointer.exists()) return;
  const existingId = stringValue(pointer.data().tournamentId);
  if (!existingId || existingId === exceptTournamentId) return;
  const existingSnap = await transaction.get(
    doc(db, 'simulationTournaments', existingId),
  );
  const existing = existingSnap.exists()
    ? mapSimulationTournament({
        id: existingSnap.id,
        data: () => existingSnap.data(),
      })
    : null;
  if (existing && tournamentParticipantStillActive(existing, uid)) {
    throw new Error('Sei già in un torneo attivo: rientra o ritirati prima.');
  }
}

function deleteTournamentPointers(
  transaction: Transaction,
  uids: readonly string[],
): void {
  const db = getFirebaseDb();
  [...new Set(uids.filter(Boolean))].forEach((uid) =>
    transaction.delete(doc(db, 'simulationTournamentMembers', uid)),
  );
}

/**
 * Dopo una sfida decisa libera gli eliminati; a torneo finito libera
 * tutti. Il tabellone/storico resta nel documento torneo.
 */
function releaseDecidedTournamentPointers(
  transaction: Transaction,
  before: SimulationTournament,
  after: SimulationTournament,
): void {
  if (after.status === 'finished' || after.status === 'cancelled' || after.status === 'expired') {
    deleteTournamentPointers(transaction, after.participantIds);
    return;
  }
  const beforeLosers = new Set(
    before.matches.map((match) => match.loserUid).filter(Boolean),
  );
  const newLosers = after.matches
    .map((match) => match.loserUid)
    .filter((uid) => uid && !beforeLosers.has(uid));
  deleteTournamentPointers(transaction, [
    ...newLosers,
    ...after.withdrawnIds.filter((uid) => !before.withdrawnIds.includes(uid)),
  ]);
}

/**
 * Da chiamare dentro la transazione che chiude la stanza: legge il
 * torneo prima delle scritture e avanza vincitore/campione una volta.
 */
async function syncTournamentFromRoomInTransaction(
  transaction: Transaction,
  room: SimulationRoom,
): Promise<void> {
  if (!room.tournamentId || !room.tournamentMatchId) return;
  const db = getFirebaseDb();
  const tournamentRef = doc(db, 'simulationTournaments', room.tournamentId);
  const snap = await transaction.get(tournamentRef);
  if (!snap.exists()) return;
  const tournament = mapSimulationTournament({
    id: snap.id,
    data: () => snap.data(),
  });
  if (!tournament || tournament.status !== 'active') return;
  const next = syncSimulationTournamentRoom(tournament, room, Date.now());
  if (JSON.stringify(next.matches) === JSON.stringify(tournament.matches)) return;
  transaction.update(tournamentRef, simulationTournamentData(next));
  releaseDecidedTournamentPointers(transaction, tournament, next);
}

async function assertSimulationCardsComplete(uid: string): Promise<void> {
  const db = getFirebaseDb();
  const [usersSnapshot, ratingsSnapshot] = await Promise.all([
    getDocs(query(collection(db, 'users'), where('groupId', '==', 'brotherhood'))),
    getDocs(query(collection(db, 'cardRatings'), where('voterUid', '==', uid))),
  ]);
  const players = usersSnapshot.docs.map(mapPlayer);
  const ratings = ratingsSnapshot.docs.flatMap((item) => {
    const rating = mapCardRating(item);
    return rating ? [rating] : [];
  });
  const actor = players.find((player) => player.id === uid);
  if (!actor || isTestAccountProfile(actor)) {
    throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
  }
  if (!isPlayableMember(actor)) {
    throw new Error('Solo un membro attivo può usare le stanze online.');
  }
  if (getCardRatingPromptState(uid, players, ratings)) {
    throw new Error('Valuta tutte le carte dei compagni per giocare online.');
  }
}

function newSimulationRoomId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function mapPlayer(snapshot: QueryDocumentSnapshot<DocumentData>): Player {
  const profile = mapProfile(snapshot.id, snapshot.data());
  return {
    ...profile,
    id: snapshot.id,
    nick: profile.name,
    role: profile.favoriteRoles[0] ?? 'CEN',
    color: profile.avatarGradient,
    history: [],
  };
}

function mapAttendance(value: unknown): MatchAttendance {
  const data =
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    in: stringArray(data.in),
    maybe: stringArray(data.maybe),
    out: stringArray(data.out),
  };
}

function mapMatch(snapshot: QueryDocumentSnapshot<DocumentData>): MatchRecord {
  const data = snapshot.data();
  const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
  const status: MatchStatus =
    data.status === 'voting' || data.status === 'completed' ? data.status : 'scheduled';
  const score =
    typeof data.score === 'object' && data.score !== null && !Array.isArray(data.score)
      ? (data.score as Record<string, unknown>)
      : {};
  return {
    id: snapshot.id,
    groupId: stringValue(data.groupId, 'brotherhood'),
    mode,
    isoDate: stringValue(data.isoDate),
    dateLabel: stringValue(data.dateLabel),
    time: stringValue(data.time),
    location: stringValue(data.location),
    pricePerPerson:
      typeof data.pricePerPerson === 'number' && Number.isFinite(data.pricePerPerson)
        ? data.pricePerPerson
        : undefined,
    createdBy: stringValue(data.createdBy),
    createdByName: stringValue(data.createdByName),
    status,
    attendance: mapAttendance(data.attendance),
    playedPlayerIds: Array.isArray(data.playedPlayerIds)
      ? stringArray(data.playedPlayerIds)
      : undefined,
    selectedPlayerIds: Array.isArray(data.selectedPlayerIds)
      ? stringArray(data.selectedPlayerIds)
      : undefined,
    ...formationsFromData(data),
    roleOverrides:
      typeof data.roleOverrides === 'object' &&
      data.roleOverrides !== null &&
      !Array.isArray(data.roleOverrides)
        ? roleRecord(data.roleOverrides)
        : undefined,
    slotOverrides:
      typeof data.slotOverrides === 'object' &&
      data.slotOverrides !== null &&
      !Array.isArray(data.slotOverrides)
        ? slotRecord(data.slotOverrides, mode, formationsFromData(data))
        : undefined,
    guestSlotOverrides:
      typeof data.guestSlotOverrides === 'object' &&
      data.guestSlotOverrides !== null &&
      !Array.isArray(data.guestSlotOverrides)
        ? guestSlotRecord(data.guestSlotOverrides, mode, formationsFromData(data))
        : undefined,
    guestCount: Math.min(5, Math.max(0, numberValue(data.guestCount))),
    youtubeLinks: sanitizeYoutubeLinks(data.youtubeLinks),
    score: { teamA: numberValue(score.teamA), teamB: numberValue(score.teamB) },
    resultEntered: data.resultEntered === true,
    resultEnteredAtMs: timestampMs(data.resultEnteredAt),
    goalDeclarationPlayerIds: stringArray(data.goalDeclarationPlayerIds),
    goalsByUser: numberRecord(data.goalsByUser),
    ownGoalsByUser: numberRecord(data.ownGoalsByUser),
    guestGoalsByGuest: numberRecord(data.guestGoalsByGuest),
    guestOwnGoalsByGuest: numberRecord(data.guestOwnGoalsByGuest),
    savesByUser: numberRecord(data.savesByUser),
    penaltySavesByUser: numberRecord(data.penaltySavesByUser),
    teamAssignments: teamRecord(data.teamAssignments),
    goalsOverrideReason: stringValue(data.goalsOverrideReason) || undefined,
    finalMatchVotes: numberRecord(data.finalMatchVotes),
    votingDeadlineAtMs: timestampMs(data.votingDeadlineAt),
    votedPlayerIds: Array.isArray(data.votedPlayerIds)
      ? stringArray(data.votedPlayerIds)
      : undefined,
    completeVoterIds: Array.isArray(data.completeVoterIds)
      ? stringArray(data.completeVoterIds)
      : undefined,
    votingAutoClosed: data.votingAutoClosed === true,
    notificationVersion: Math.max(0, Math.floor(numberValue(data.notificationVersion))),
  };
}

function timestampMs(value: unknown): number | undefined {
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return undefined;
}

function nextNotificationVersion(data: DocumentData): number {
  return Math.max(0, Math.floor(numberValue(data.notificationVersion))) + 1;
}

function mapPoll(snapshot: QueryDocumentSnapshot<DocumentData>): MatchPoll {
  const data = snapshot.data();
  const options: PollOption[] = Array.isArray(data.options)
    ? data.options.flatMap((item, index) => {
        if (typeof item !== 'object' || item === null || Array.isArray(item)) return [];
        const option = item as Record<string, unknown>;
        const id = stringValue(option.id, `option-${index + 1}`);
        const isoDate = stringValue(option.isoDate);
        const time = stringValue(option.time);
        const label = stringValue(option.label);
        if (!/^option-[1-6]$/.test(id) || (!label && (!isoDate || !time))) return [];
        return [{ id, isoDate, time, location: stringValue(option.location), label: label || undefined }];
      })
    : [];
  const optionIds = new Set(options.map((option) => option.id));
  const votes =
    typeof data.votes === 'object' && data.votes !== null && !Array.isArray(data.votes)
      ? Object.fromEntries(
          Object.entries(data.votes).filter(
            (entry): entry is [string, string] =>
              typeof entry[1] === 'string' && optionIds.has(entry[1]),
          ),
        )
      : {};
  return {
    id: snapshot.id,
    groupId: stringValue(data.groupId, 'brotherhood'),
    question: stringValue(data.question, 'Quando giochiamo la prossima partita?'),
    createdBy: stringValue(data.createdBy),
    createdByName: stringValue(data.createdByName),
    status: data.status === 'closed' ? 'closed' : 'open',
    kind: data.kind === 'yesNo' ? 'yesNo' : data.kind === 'carpool' ? 'carpool' : 'schedule',
    linkedMatchId: stringValue(data.linkedMatchId) || undefined,
    options,
    votes,
    createdAtMs: timestampMs(data.createdAt),
    updatedAtMs: timestampMs(data.updatedAt),
    closedAtMs: timestampMs(data.closedAt),
    notificationVersion: Math.max(0, Math.floor(numberValue(data.notificationVersion))),
  };
}

function mapCarDriver(snapshot: QueryDocumentSnapshot<DocumentData>): CarDriver | null {
  const data = snapshot.data();
  if (stringValue(data.uid) !== snapshot.id) return null;
  return {
    uid: snapshot.id,
    createdAtMs: timestampMs(data.createdAt),
    updatedAtMs: timestampMs(data.updatedAt),
  };
}

function mapRideRequest(snapshot: QueryDocumentSnapshot<DocumentData>): RideRequest | null {
  const data = snapshot.data();
  const driverUid = stringValue(data.driverUid);
  const status = data.status;
  const mode = data.mode === 'broadcast' ? 'broadcast' : 'direct';
  const responses =
    typeof data.responses === 'object' && data.responses !== null && !Array.isArray(data.responses)
      ? Object.fromEntries(
          Object.entries(data.responses).filter(
            (entry): entry is [string, 'accepted' | 'rejected'] =>
              entry[0] !== snapshot.id &&
              (entry[1] === 'accepted' || entry[1] === 'rejected'),
          ),
        )
      : {};
  if (
    stringValue(data.passengerUid) !== snapshot.id ||
    driverUid === snapshot.id ||
    (status !== 'pending' && status !== 'accepted' && status !== 'rejected') ||
    (mode === 'direct' && !driverUid) ||
    (mode === 'broadcast' && status === 'accepted' && responses[driverUid] !== 'accepted') ||
    (mode === 'broadcast' && status !== 'accepted' && driverUid)
  ) {
    return null;
  }
  return {
    passengerUid: snapshot.id,
    driverUid,
    status,
    mode,
    responses,
    version: Math.max(1, Math.floor(numberValue(data.version)) || 1),
    createdAtMs: timestampMs(data.createdAt),
    updatedAtMs: timestampMs(data.updatedAt),
  };
}

function sortMatches(matches: MatchRecord[]): MatchRecord[] {
  return [...matches].sort((a, b) =>
    `${a.isoDate}T${a.time}`.localeCompare(`${b.isoDate}T${b.time}`),
  );
}

async function assertPollNotExpired(pollId: string): Promise<void> {
  const db = getFirebaseDb();
  const pollSnapshot = await getDoc(doc(db, 'polls', pollId));
  if (!pollSnapshot.exists()) throw new Error('Sondaggio non trovato.');
  const poll = mapPoll(pollSnapshot as QueryDocumentSnapshot<DocumentData>);
  if (poll.status !== 'open') throw new Error('Questo sondaggio è chiuso.');
  const kind = pollKindOf(poll);
  if (kind === 'schedule') {
    const matchesSnapshot = await getDocs(
      query(collection(db, 'matches'), where('groupId', '==', poll.groupId)),
    );
    const upcoming = getNearestMatch(matchesSnapshot.docs.map(mapMatch));
    if (upcoming) {
      throw new Error('Sondaggio giorno/orario chiuso: la prossima partita è già fissata.');
    }
    return;
  }
  if (!poll.linkedMatchId) throw new Error('Sondaggio non collegato alla prossima partita.');
  const matchSnapshot = await getDoc(doc(db, 'matches', poll.linkedMatchId));
  if (!matchSnapshot.exists()) throw new Error('Partita collegata non trovata.');
  const match = mapMatch(matchSnapshot as QueryDocumentSnapshot<DocumentData>);
  if (isPollExpired(poll, match)) {
    throw new Error('Sondaggio scaduto al calcio d’inizio della partita.');
  }
}

async function readBackupCollection(
  path: [string, ...string[]],
): Promise<BackupDocument[]> {
  const snapshot = await getDocs(collection(getFirebaseDb(), ...path));
  return snapshot.docs
    .map((item) => serializeBackupDocument(item.id, item.data()))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function createFirebaseRepositories(): Omit<Repositories, 'push'> {
  return {
    auth: {
      observeAuth(onChange, onError) {
        let unsubscribe: Unsubscribe = () => {};
        let cancelled = false;
        getFirebaseAuth()
          .then((auth) => {
            if (cancelled) return;
            unsubscribe = onAuthStateChanged(
              auth,
              (user: User | null) =>
                onChange(user ? { uid: user.uid, email: user.email ?? '' } : null),
              (error) => onError(authErrorMessage(error)),
            );
          })
          .catch((error) => onError(asError(error)));
        return () => {
          cancelled = true;
          unsubscribe();
        };
      },
      async signIn(email, password) {
        try {
          const auth = await getFirebaseAuth();
          await signInWithEmailAndPassword(auth, email.trim(), password);
        } catch (error) {
          throw authErrorMessage(error);
        }
      },
      async signOut() {
        const auth = await getFirebaseAuth();
        await firebaseSignOut(auth);
      },
      async sendPasswordReset(email) {
        try {
          const auth = await getFirebaseAuth();
          await sendPasswordResetEmail(auth, email.trim());
        } catch (error) {
          throw authErrorMessage(error);
        }
      },
    },

    profiles: {
      observeProfile(uid, onChange, onError) {
        return onSnapshot(
          doc(getFirebaseDb(), 'users', uid),
          (snapshot) => onChange(snapshot.exists() ? mapProfile(uid, snapshot.data()) : null),
          (error) => onError(asError(error)),
        );
      },
      observeAvatarClaims(onChange, onError) {
        return onSnapshot(
          collection(getFirebaseDb(), 'avatarClaims'),
          (snapshot) => onChange(snapshot.docs.map(mapAvatarClaim)),
          (error) => onError(asError(error)),
        );
      },

      async saveProfile(profile) {
        const db = getFirebaseDb();
        const profileRef = doc(db, 'users', profile.uid);
        const testAccount = isTestAccountProfile(profile);
        const effectiveAvatarUrl = testAccount ? '' : profile.avatarUrl;
        const nextPreset = avatarPresetFromUrl(effectiveAvatarUrl);
        const claimsRef = collection(db, 'avatarClaims');
        const nextClaimRef = nextPreset ? doc(claimsRef, nextPreset.id) : null;

        await runTransaction(db, async (transaction) => {
          // Tutte le letture prima delle scritture: profilo, claim del
          // nuovo preset e tutti i claim già intestati a questo utente.
          const profileSnapshot = await transaction.get(profileRef);
          // I preset sono solo cinque: leggerli tutti in transazione
          // rende claim/rilascio atomici e pulisce eventuali claim
          // extra dello stesso utente senza query in transazione.
          const claimSnapshots = await Promise.all(
            AVATAR_PRESETS.map((preset) => transaction.get(doc(claimsRef, preset.id))),
          );
          const nextClaimSnapshot = nextPreset
            ? claimSnapshots.find((snapshot) => snapshot.id === nextPreset.id) ?? null
            : null;
          const claimsForPlan: AvatarClaim[] = claimSnapshots
            .filter((snapshot) => snapshot.exists())
            .map((snapshot) => ({
              presetId: snapshot.id,
              uid: stringValue(snapshot.data().uid),
              avatarUrl: stringValue(snapshot.data().avatarUrl),
            }));

          const existingTestAccount =
            testAccount ||
            (profileSnapshot.exists() && isTestProfileData(profileSnapshot.data()));
          const plan = planAvatarClaimChange({
            uid: profile.uid,
            nextAvatarUrl: existingTestAccount ? '' : effectiveAvatarUrl,
            claims: claimsForPlan,
          });
          if (!plan) {
            // Occupato da un altro: niente scritture, resta il vecchio avatar.
            throw avatarOccupiedError(nextPreset as AvatarPreset);
          }

          const ownClaimRefs = new Map(
            claimSnapshots
              .filter(
                (snapshot) =>
                  snapshot.exists() && stringValue(snapshot.data().uid) === profile.uid,
              )
              .map((snapshot) => [snapshot.id, snapshot.ref]),
          );
          plan.releasePresetIds.forEach((presetId) => {
            const releaseRef = ownClaimRefs.get(presetId);
            if (releaseRef) transaction.delete(releaseRef);
          });

          if (!existingTestAccount && nextPreset && nextClaimRef) {
            transaction.set(
              nextClaimRef,
              {
                uid: profile.uid,
                avatarUrl: nextPreset.src,
                ...(nextClaimSnapshot?.exists() && nextClaimSnapshot.data().createdAt
                  ? {}
                  : { createdAt: serverTimestamp() }),
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
          }

          transaction.set(
            profileRef,
            {
              name: profile.name,
              email: profile.email,
              groupId: profile.groupId,
              jerseyNumber: profile.jerseyNumber,
              favoriteRoles: profile.favoriteRoles,
              avatarUrl: existingTestAccount ? '' : profile.avatarUrl,
              avatarGradient: profile.avatarGradient,
              isProfileCompleted: profile.isProfileCompleted,
              suspended: profileSnapshot.exists() ? profileSnapshot.data().suspended === true : false,
              isFixedGoalkeeper: existingTestAccount
                ? false
                : profileSnapshot.exists()
                  ? profileSnapshot.data().isFixedGoalkeeper === true
                  : false,
              isTestAccount: existingTestAccount,
              ...(profileSnapshot.exists() && profileSnapshot.data().createdAt
                ? {}
                : { createdAt: serverTimestamp() }),
              // Primo salvataggio/onboarding = primo accesso registrato;
              // le modifiche successive non riscrivono lastSeenAt.
              ...(profileSnapshot.exists() && profileSnapshot.data().lastSeenAt
                ? {}
                : { lastSeenAt: serverTimestamp() }),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        });
      },

      async ensureAvatarClaim(profile) {
        if (isTestAccountProfile(profile)) return 'not-preset';
        const preset = avatarPresetFromUrl(profile.avatarUrl);
        if (!preset || !profile.isProfileCompleted) return 'not-preset';

        const db = getFirebaseDb();
        const profileRef = doc(db, 'users', profile.uid);
        const claimsRef = collection(db, 'avatarClaims');
        const claimRef = doc(claimsRef, preset.id);

        return runTransaction(db, async (transaction) => {
          const profileSnapshot = await transaction.get(profileRef);
          const claimSnapshots = await Promise.all(
            AVATAR_PRESETS.map((item) => transaction.get(doc(claimsRef, item.id))),
          );
          const claimSnapshot =
            claimSnapshots.find((snapshot) => snapshot.id === preset.id) ??
            (await transaction.get(claimRef));

          // Il profilo potrebbe essere cambiato nel frattempo: non
          // reclamare un avatar che non è più quello corrente.
          if (
            !profileSnapshot.exists() ||
            profileSnapshot.data().isProfileCompleted !== true ||
            stringValue(profileSnapshot.data().avatarUrl) !== preset.src
          ) {
            return 'not-preset' as const;
          }

          if (claimSnapshot.exists() && stringValue(claimSnapshot.data().uid) !== profile.uid) {
            return 'occupied-by-other' as const;
          }

          claimSnapshots
            .filter(
              (snapshot) =>
                snapshot.exists() &&
                snapshot.id !== preset.id &&
                stringValue(snapshot.data().uid) === profile.uid,
            )
            .forEach((snapshot) => transaction.delete(snapshot.ref));

          if (claimSnapshot.exists()) return 'already-mine' as const;

          transaction.set(claimRef, {
            uid: profile.uid,
            avatarUrl: preset.src,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return 'claimed' as const;
        });
      },

      async recordLastSeen(uid) {
        const actor = await currentActor({ allowTestAccount: true });
        if (actor.uid !== uid) {
          throw new Error('Puoi registrare solo il tuo ultimo accesso.');
        }
        await updateDoc(doc(getFirebaseDb(), 'users', uid), {
          lastSeenAt: serverTimestamp(),
        });
      },

      observeAllProfiles(onChange, onError) {
        const profilesQuery = query(
          collection(getFirebaseDb(), 'users'),
          where('groupId', '==', 'brotherhood'),
        );
        return onSnapshot(
          profilesQuery,
          (snapshot) =>
            onChange(
              snapshot.docs
                .map((profileDoc) => mapProfile(profileDoc.id, profileDoc.data()))
                .sort((a, b) => a.name.localeCompare(b.name, 'it')),
            ),
          (error) => onError(asError(error)),
        );
      },

      async adminUpdateProfile(uid, patch) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) throw new Error('Solo l’admin può modificare i membri.');
        const validated = validateAdminProfilePatch(patch);
        if (!validated.ok) throw new Error(validated.error);
        const db = getFirebaseDb();
        const ref = doc(db, 'users', uid);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Profilo membro non trovato.');
          transaction.update(ref, {
            name: validated.value.name,
            jerseyNumber: validated.value.jerseyNumber,
            favoriteRoles: validated.value.favoriteRoles,
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminFreeAvatar(uid) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) throw new Error('Solo l’admin può liberare un avatar.');
        const db = getFirebaseDb();
        const profileRef = doc(db, 'users', uid);
        const claimsRef = collection(db, 'avatarClaims');
        await runTransaction(db, async (transaction) => {
          const profileSnapshot = await transaction.get(profileRef);
          if (!profileSnapshot.exists()) throw new Error('Profilo membro non trovato.');
          const claimSnapshots = await Promise.all(
            AVATAR_PRESETS.map((preset) => transaction.get(doc(claimsRef, preset.id))),
          );
          claimSnapshots
            .filter(
              (snapshot) => snapshot.exists() && stringValue(snapshot.data().uid) === uid,
            )
            .forEach((snapshot) => transaction.delete(snapshot.ref));
          transaction.update(profileRef, {
            avatarUrl: '',
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminSetSuspended(uid, suspended) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) throw new Error('Solo l’admin può sospendere un membro.');
        if (actor.uid === uid) throw new Error('Non puoi sospendere te stesso.');
        const db = getFirebaseDb();
        const ref = doc(db, 'users', uid);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Profilo membro non trovato.');
          transaction.update(ref, { suspended, updatedAt: serverTimestamp() });
        });
      },
      async adminSetFixedGoalkeeper(uid, enabled) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) {
          throw new Error('Solo l’admin Domenico può scegliere i portieri fissi.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'users', uid);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Profilo membro non trovato.');
          if (enabled && isTestProfileData(snapshot.data())) {
            throw new Error('FlegreaTester è un account test: non può essere portiere fisso.');
          }
          if ((snapshot.data().isFixedGoalkeeper === true) !== enabled) {
            transaction.update(ref, {
              isFixedGoalkeeper: enabled,
              updatedAt: serverTimestamp(),
            });
          }
        });
      },

      async adminDeleteMember(uid): Promise<AdminDeleteMemberSummary> {
        const actor = await currentActor();
        const db = getFirebaseDb();
        const profileRef = doc(db, 'users', uid);
        const profileSnapshot = await getDoc(profileRef);
        if (!profileSnapshot.exists()) throw new Error('Profilo membro non trovato.');
        const profile = mapProfile(uid, profileSnapshot.data());
        if (
          !canAdminDeleteMember({
            actorUid: actor.uid,
            actorEmail: actor.email,
            targetUid: uid,
            targetEmail: profile.email,
          })
        ) {
          throw new Error('Solo l’admin Domenico può eliminare un altro membro.');
        }
        if (profile.groupId !== 'brotherhood') {
          throw new Error('Profilo non appartenente al gruppo Brotherhood.');
        }

        const [
          groupSnapshot,
          avatarClaimsSnapshot,
          cardRatingsGivenSnapshot,
          cardRatingsReceivedSnapshot,
          pushSubscriptionsSnapshot,
          matchesSnapshot,
          pollsSnapshot,
          notificationEventsSnapshot,
          simulationCreatedSnapshot,
          simulationPlayedSnapshot,
          simulationRoomsSnapshot,
          simulationRoomMembersSnapshot,
          simulationTournamentsSnapshot,
          simulationTournamentMembersSnapshot,
        ] = await Promise.all([
          getDoc(doc(db, 'groups', 'brotherhood')),
          getDocs(query(collection(db, 'avatarClaims'), where('uid', '==', uid))),
          getDocs(query(collection(db, 'cardRatings'), where('voterUid', '==', uid))),
          getDocs(query(collection(db, 'cardRatings'), where('targetUid', '==', uid))),
          getDocs(query(collection(db, 'pushSubscriptions'), where('uid', '==', uid))),
          getDocs(query(collection(db, 'matches'), where('groupId', '==', 'brotherhood'))),
          getDocs(query(collection(db, 'polls'), where('groupId', '==', 'brotherhood'))),
          getDocs(query(collection(db, 'notificationEvents'), where('uid', '==', uid))),
          getDocs(query(collection(db, 'simulationResults'), where('creatorUid', '==', uid))),
          getDocs(query(collection(db, 'simulationResults'), where('playerIds', 'array-contains', uid))),
          getDocs(query(collection(db, 'simulationRooms'), where('participantIds', 'array-contains', uid))),
          getDocs(collection(db, 'simulationRoomMembers')),
          getDocs(query(collection(db, 'simulationTournaments'), where('participantIds', 'array-contains', uid))),
          getDocs(collection(db, 'simulationTournamentMembers')),
        ]);

        const operations: Array<(batch: WriteBatch) => void> = [];
        const summary: AdminDeleteMemberSummary = {
          avatarClaims: avatarClaimsSnapshot.size,
          cardRatings: 0,
          pushSubscriptions: pushSubscriptionsSnapshot.size,
          futureMatches: 0,
          openPolls: 0,
          carpoolDocuments: 0,
          simulationResults: 0,
          simulationRooms: 0,
          simulationTournaments: 0,
        };

        avatarClaimsSnapshot.docs.forEach((item) =>
          operations.push((batch) => batch.delete(item.ref)),
        );

        const cardRatingRefs = new Map(
          [...cardRatingsGivenSnapshot.docs, ...cardRatingsReceivedSnapshot.docs].map(
            (item) => [item.ref.path, item.ref],
          ),
        );
        summary.cardRatings = cardRatingRefs.size;
        cardRatingRefs.forEach((ref) =>
          operations.push((batch) => batch.delete(ref)),
        );

        pushSubscriptionsSnapshot.docs.forEach((item) =>
          operations.push((batch) => batch.delete(item.ref)),
        );
        notificationEventsSnapshot.docs.forEach((item) =>
          operations.push((batch) => batch.delete(item.ref)),
        );
        // Classifica Simulatore separata: elimina le simulazioni
        // create dal membro o in cui ha giocato, senza riferimenti orfani.
        const simulationRefs = new Map(
          [...simulationCreatedSnapshot.docs, ...simulationPlayedSnapshot.docs].map(
            (item) => [item.ref.path, item.ref],
          ),
        );
        summary.simulationResults = simulationRefs.size;
        simulationRefs.forEach((ref) =>
          operations.push((batch) => batch.delete(ref)),
        );
        // Stanze online: via stanze del membro e puntatori attivi
        // collegati (anche dell'avversario), niente lobby orfane.
        summary.simulationRooms = simulationRoomsSnapshot.size;
        const deletedRoomIds = new Set(simulationRoomsSnapshot.docs.map((item) => item.id));
        simulationRoomsSnapshot.docs.forEach((item) =>
          operations.push((batch) => batch.delete(item.ref)),
        );
        simulationRoomMembersSnapshot.docs
          .filter((item) => item.id === uid || deletedRoomIds.has(stringValue(item.data().roomId)))
          .forEach((item) => operations.push((batch) => batch.delete(item.ref)));

        // Tornei: lobby senza il membro, attivo con forfait/avanzamento
        // avversario, finito conservato come storico/coppa. Puntatori
        // del membro e dei tornei chiusi vengono liberati.
        const tournamentPointerDeletes = new Set<string>([uid]);
        simulationTournamentsSnapshot.docs.forEach((item) => {
          const tournament = mapSimulationTournament(item);
          if (!tournament) return;
          summary.simulationTournaments += 1;
          if (tournament.status === 'lobby') {
            const participantIds = tournament.participantIds.filter((id) => id !== uid);
            const next: SimulationTournament = {
              ...tournament,
              participantIds,
              hostUid:
                tournament.hostUid === uid
                  ? participantIds[0] ?? tournament.hostUid
                  : tournament.hostUid,
              status: participantIds.length ? 'lobby' : 'cancelled',
            };
            operations.push((batch) =>
              batch.update(item.ref, simulationTournamentData(next)),
            );
            if (!participantIds.length) {
              tournament.participantIds.forEach((id) => tournamentPointerDeletes.add(id));
            }
          } else if (tournament.status === 'active') {
            const next = withdrawFromSimulationTournament(tournament, uid, Date.now());
            operations.push((batch) =>
              batch.update(item.ref, simulationTournamentData(next)),
            );
            if (next.status === 'finished') {
              next.participantIds.forEach((id) => tournamentPointerDeletes.add(id));
            }
          } else if (tournament.status === 'cancelled' || tournament.status === 'expired') {
            tournament.participantIds.forEach((id) => tournamentPointerDeletes.add(id));
          }
        });
        simulationTournamentMembersSnapshot.docs
          .filter((item) => tournamentPointerDeletes.has(item.id))
          .forEach((item) => operations.push((batch) => batch.delete(item.ref)));

        if (groupSnapshot.exists()) {
          const memberIds = stringArray(groupSnapshot.data().memberIds);
          const nextMemberIds = cleanGroupMemberIds(memberIds, uid);
          if (nextMemberIds.length !== memberIds.length) {
            operations.push((batch) =>
              batch.update(groupSnapshot.ref, {
                memberIds: nextMemberIds,
                updatedAt: serverTimestamp(),
              }),
            );
          }
        }

        // Solo partite non terminate: storico, tabellini e pagelle
        // concluse restano esattamente come sono stati giocati/votati.
        matchesSnapshot.docs.forEach((matchDoc) => {
          const cleanup = cleanFutureMatchForDeletedMember(mapMatch(matchDoc), uid);
          if (!cleanup) return;
          summary.futureMatches += 1;
          operations.push((batch) =>
            batch.update(matchDoc.ref, {
              ...cleanup,
              updatedAt: serverTimestamp(),
            }),
          );
        });

        const openPolls = pollsSnapshot.docs
          .map((pollDoc) => ({ pollDoc, poll: mapPoll(pollDoc) }))
          .filter(({ poll }) => poll.status === 'open');
        await Promise.all(
          openPolls.map(async ({ pollDoc, poll }) => {
            const nextVotes = cleanOpenPollVotesForDeletedMember(poll, uid);
            if (nextVotes) {
              summary.openPolls += 1;
              operations.push((batch) =>
                batch.update(pollDoc.ref, {
                  votes: nextVotes,
                  updatedAt: serverTimestamp(),
                }),
              );
            }

            const [driversSnapshot, requestsSnapshot] = await Promise.all([
              getDocs(collection(db, 'polls', pollDoc.id, 'carDrivers')),
              getDocs(collection(db, 'polls', pollDoc.id, 'rideRequests')),
            ]);
            driversSnapshot.docs
              .filter((driverDoc) => driverDoc.id === uid)
              .forEach((driverDoc) => {
                summary.carpoolDocuments += 1;
                operations.push((batch) => batch.delete(driverDoc.ref));
              });
            requestsSnapshot.docs.forEach((requestDoc) => {
              const request = mapRideRequest(requestDoc);
              if (!request) return;
              const cleanup = cleanRideRequestForDeletedMember(request, uid);
              if (!cleanup) return;
              summary.carpoolDocuments += 1;
              if (cleanup.action === 'delete') {
                operations.push((batch) => batch.delete(requestDoc.ref));
              } else {
                operations.push((batch) =>
                  batch.update(requestDoc.ref, {
                    driverUid: cleanup.driverUid,
                    status: cleanup.status,
                    responses: cleanup.responses,
                    version: cleanup.version,
                    updatedAt: serverTimestamp(),
                  }),
                );
              }
            });
          }),
        );

        // Batch da massimo 400 operazioni. Il profilo si elimina per
        // ultimo: se una pulizia fallisce, il membro resta visibile in
        // Admin e l'operazione si può riprovare senza riferimenti orfani
        // impossibili da raggiungere dall'interfaccia.
        for (let index = 0; index < operations.length; index += 400) {
          const batch = writeBatch(db);
          operations.slice(index, index + 400).forEach((operation) => operation(batch));
          await batch.commit();
        }
        await deleteDoc(profileRef);
        return summary;
      },
    },

    players: {
      observeGroupPlayers(groupId, onChange, onError) {
        const playersQuery = query(
          collection(getFirebaseDb(), 'users'),
          where('groupId', '==', groupId),
        );
        return onSnapshot(
          playersQuery,
          (snapshot) =>
            onChange(
              snapshot.docs
                .map(mapPlayer)
                .filter((player) => player.isProfileCompleted)
                .sort((a, b) => a.name.localeCompare(b.name, 'it')),
            ),
          (error) => onError(asError(error)),
        );
      },
    },

    matches: {
      observeGroupMatches(groupId, onChange, onError) {
        const matchesQuery = query(
          collection(getFirebaseDb(), 'matches'),
          where('groupId', '==', groupId),
        );
        let sequence = 0;
        const autoClosedFinalVotes = new Map<string, { finalMatchVotes: Record<string, number>; votedPlayerIds: string[]; completeVoterIds: string[] }>();
        return onSnapshot(
          matchesQuery,
          (snapshot) => {
            const currentSequence = ++sequence;
            const rawMatches = sortMatches(snapshot.docs.map(mapMatch));
            const matches = rawMatches.map((match) =>
              isVotingExpired(match, Date.now())
                ? {
                    ...match,
                    status: 'completed' as const,
                    votingAutoClosed: true,
                    votingFinalizationPending: true,
                  }
                : match,
            );
            onChange(matches);
            // Chiusura automatica completa o scadenza pagelle: medie
            // derivate dai voti rivelati (+6 implicito mancanti). A
            // scadenza la partita è Conclusa in derivata anche prima
            // che un client persista status=completed.
            const nowMs = Date.now();
            const autoClosed = rawMatches.filter(
              (match) =>
                (match.status === 'completed' &&
                  match.votingAutoClosed &&
                  Object.keys(match.finalMatchVotes).length === 0) ||
                isVotingExpired(match, nowMs),
            );
            if (autoClosed.length === 0) return;
            void Promise.all(
              autoClosed.map(async (match) => {
                const cacheKey = `${match.id}:${match.notificationVersion ?? 0}`;
                const cached = autoClosedFinalVotes.get(cacheKey);
                if (cached) return [match.id, cached] as const;
                const votesSnapshot = await getDocs(
                  collection(getFirebaseDb(), 'matches', match.id, 'votes'),
                );
                const votes = votesSnapshot.docs.map((voteDoc) => {
                  const data = voteDoc.data();
                  return {
                    voterUid: stringValue(data.voterUid),
                    targetUid: stringValue(data.targetUid),
                    vote: numberValue(data.vote),
                  };
                });
                const playedIds = getPlayedPlayerIds(match);
                const finalMatchVotes = computeFinalMatchVotes(playedIds, votes);
                const derived = {
                  finalMatchVotes,
                  votedPlayerIds: submittedVoterIds(playedIds, votes),
                  completeVoterIds: completeVoterIdsFromVotes(playedIds, votes),
                };
                autoClosedFinalVotes.set(cacheKey, derived);
                return [match.id, derived] as const;
              }),
            )
              .then((entries) => {
                if (currentSequence !== sequence) return;
                const byMatchId = new Map(entries);
                onChange(
                  matches.map((match) => {
                    const derived = byMatchId.get(match.id);
                    if (!derived) return match;
                    const expired = isVotingExpired(match, Date.now());
                    return {
                      ...match,
                      ...derived,
                      ...(expired
                        ? {
                            status: 'completed' as const,
                            votingAutoClosed: true,
                            votingFinalizationPending: true,
                          }
                        : {}),
                    };
                  }),
                );
              })
              .catch(() => {
                // Le partite restano visibili; le medie derivate si
                // riprovano al prossimo snapshot.
              });
          },
          (error) => onError(asError(error)),
        );
      },

      observeMatchVotes(matchId, onChange, onError) {
        let unsubscribe: Unsubscribe = () => {};
        let cancelled = false;
        getFirebaseAuth()
          .then((auth) => {
            if (cancelled) return;
            const user = auth.currentUser;
            if (!user) {
              onChange([]);
              return;
            }
            const votesCollection = collection(getFirebaseDb(), 'matches', matchId, 'votes');
            // Voti segreti: un membro legge solo i propri voti dati.
            // Solo l'admin legge tutti i voti per finalizzare le medie;
            // gli altri vedono progresso (votedPlayerIds) e, a chiusura,
            // finalMatchVotes nel documento partita.
            const votesQuery = isAdminEmail(user.email)
              ? votesCollection
              : query(votesCollection, where('voterUid', '==', user.uid));
            unsubscribe = onSnapshot(
              votesQuery,
              (snapshot) =>
                onChange(
                  snapshot.docs.map((voteDoc) => {
                    const data = voteDoc.data();
                    return {
                      voterUid: stringValue(data.voterUid),
                      targetUid: stringValue(data.targetUid),
                      vote: numberValue(data.vote),
                    };
                  }),
                ),
              (error) => onError(asError(error)),
            );
          })
          .catch((error) => onError(asError(error)));
        return () => {
          cancelled = true;
          unsubscribe();
        };
      },

      observeMatchAwardVotes(matchId, revealResults, onChange, onError) {
        let unsubscribe: Unsubscribe = () => {};
        let cancelled = false;
        getFirebaseAuth().then((auth) => {
          if (cancelled) return;
          const user = auth.currentUser;
          if (!user) { onChange([]); return; }
          const awardRef = collection(getFirebaseDb(), 'matches', matchId, 'awardVotes');
          const awardQuery = revealResults || isAdminEmail(user.email)
            ? awardRef
            : query(awardRef, where('voterUid', '==', user.uid));
          unsubscribe = onSnapshot(awardQuery, (snapshot) => onChange(snapshot.docs.map((item) => {
            const data = item.data();
            const voterUid = stringValue(data.voterUid);
            return { voterUid, choices: sanitizeAwardChoices(data.choices, voterUid, data.choices && typeof data.choices === 'object' ? Object.values(data.choices).filter((value): value is string => typeof value === 'string') : []) };
          })), (error) => onError(asError(error)));
        }).catch((error) => onError(asError(error)));
        return () => { cancelled = true; unsubscribe(); };
      },

      async submitAwardVotes(matchId, voterId, choices) {
        const actor = await currentActor();
        if (actor.uid !== voterId) throw new Error('Puoi votare i premi solo a tuo nome.');
        await assertNoTestAccountUids(Object.values(choices), 'votare FlegreaTester nei premi');
        const db = getFirebaseDb();
        const matchRef = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(matchRef);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (data.status !== 'voting' || (timestampMs(data.votingDeadlineAt) ?? Infinity) <= Date.now()) {
            throw new Error('Premi divertenti chiusi con le pagelle.');
          }
          const playedPlayerIds = getPlayedPlayerIds({
            attendance: mapAttendance(data.attendance),
            playedPlayerIds: Array.isArray(data.playedPlayerIds) ? stringArray(data.playedPlayerIds) : undefined,
            selectedPlayerIds: Array.isArray(data.selectedPlayerIds) ? stringArray(data.selectedPlayerIds) : undefined,
          });
          if (!playedPlayerIds.includes(voterId)) throw new Error('Solo chi ha giocato vota i premi divertenti.');
          const clean = sanitizeAwardChoices(choices, voterId, playedPlayerIds);
          const awardRef = doc(db, 'matches', matchId, 'awardVotes', voterId);
          const existing = await transaction.get(awardRef);
          if (Object.keys(clean).length === 0) {
            if (existing.exists()) transaction.delete(awardRef);
            return;
          }
          transaction.set(awardRef, {
            voterUid: voterId,
            choices: clean,
            playedPlayerIds,
            ...(existing.exists() && existing.data().createdAt ? {} : { createdAt: serverTimestamp() }),
            updatedAt: serverTimestamp(),
          }, { merge: false });
        });
      },

      async createMatch(groupId, match) {
        const actor = await currentActor();
        if (actor.uid !== match.createdBy) {
          throw new Error('Puoi creare una partita solo a tuo nome.');
        }
        const db = getFirebaseDb();
        const ref = doc(collection(db, 'matches'));
        const candidateIds = [...new Set([match.createdBy, ...(match.initialAttendanceIn ?? [])])];
        await runTransaction(db, async (transaction) => {
          const profiles = await Promise.all(
            candidateIds.map((uid) => transaction.get(doc(db, 'users', uid))),
          );
          const activePlayerIds = profiles.flatMap((snapshot, index) => {
            const data = snapshot.exists() ? snapshot.data() : null;
            return data?.groupId === groupId && data?.isProfileCompleted === true && data?.suspended !== true && !isTestProfileData(data ?? undefined)
              ? [candidateIds[index]]
              : [];
          });
          if (!activePlayerIds.includes(match.createdBy)) {
            throw new Error('Profilo creatore non attivo.');
          }
          const setup = normalizeInitialMatchSetup({
            mode: match.mode,
            creatorId: match.createdBy,
            activePlayerIds,
            attendanceIn: match.initialAttendanceIn,
            guestCount: match.initialGuestCount,
            slotOverrides: match.initialSlotOverrides,
            guestSlotOverrides: match.initialGuestSlotOverrides,
            whiteFormation: match.whiteFormation,
            blackFormation: match.blackFormation,
            brotherhoodFormation: match.brotherhoodFormation,
          });
          transaction.set(ref, {
            groupId,
            mode: match.mode,
            isoDate: match.isoDate,
            dateLabel: match.dateLabel,
            time: match.time,
            location: match.location,
            ...(match.pricePerPerson && match.pricePerPerson > 0
              ? { pricePerPerson: match.pricePerPerson }
              : {}),
            createdBy: match.createdBy,
            createdByName: match.createdByName,
            status: 'scheduled',
            attendance: { in: setup.attendanceIn, maybe: [], out: [] },
            selectedPlayerIds: setup.attendanceIn,
            roleOverrides: setup.roleOverrides,
            slotOverrides: setup.slotOverrides,
            guestSlotOverrides: setup.guestSlotOverrides,
            whiteFormation: setup.whiteFormation,
            blackFormation: setup.blackFormation,
            brotherhoodFormation: setup.brotherhoodFormation,
            guestCount: setup.guestCount,
            youtubeLinks: [],
            score: { teamA: 0, teamB: 0 },
            resultEntered: false,
            goalDeclarationPlayerIds: [],
            goalsByUser: {},
            ownGoalsByUser: {},
            guestGoalsByGuest: {},
            guestOwnGoalsByGuest: {},
            savesByUser: {},
            penaltySavesByUser: {},
            teamAssignments: {},
            goalsOverrideReason: '',
            finalMatchVotes: {},
            votedPlayerIds: [],
            completeVoterIds: [],
            votingAutoClosed: false,
            notificationVersion: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        return ref.id;
      },

      async setRsvp(matchId, playerId, status) {
        const actor = await currentActor();
        if (actor.uid !== playerId) {
          throw new Error('Puoi modificare solo la tua presenza.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          const attendance = mapAttendance(data.attendance);
          const next = nextAttendance(attendance, playerId, status);
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          transaction.update(ref, {
            attendance: next,
            selectedPlayerIds: selectedFromAttendance(mode, guestCount, next),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async setGuestCount(matchId, guestCount) {
        const actor = await currentActor();
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        const safeGuestCount = Math.min(5, Math.max(0, Math.floor(guestCount)));
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          assertCanManageMatch(data, actor, 'gestire gli esterni');
          if (data.status !== 'scheduled' || (matchIsEnded(data) && !isAdminEmail(actor.email))) {
            throw new Error('La partita è terminata: solo l’admin può correggere gli esterni.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          if (mode !== '5v5') throw new Error('Gli esterni temporanei valgono solo nel 5v5.');
          const attendance = mapAttendance(data.attendance);
          transaction.update(ref, {
            guestCount: safeGuestCount,
            guestSlotOverrides: pruneGuestSlotOverrides(
              guestSlotRecord(data.guestSlotOverrides, mode, formationsFromData(data)),
              safeGuestCount,
            ),
            selectedPlayerIds: selectedFromAttendance(mode, safeGuestCount, attendance),
            ...(isAdminEmail(actor.email)
              ? { notificationVersion: nextNotificationVersion(data) }
              : {}),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async setMatchSlot(matchId, playerId, slotId) {
        const actor = await currentActor();
        await assertNoTestAccountUids([playerId], 'mettere FlegreaTester in formazione');
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (
            !canMoveRegisteredPlayer(
              { createdBy: stringValue(data.createdBy) },
              playerId,
              actor.uid,
              actor.email,
            )
          ) {
            throw new Error(
              'Accedi come membro Brotherhood per spostare i giocatori.',
            );
          }
          if (data.status !== 'scheduled' || (matchIsEnded(data) && !isAdminEmail(actor.email))) {
            throw new Error('La partita è terminata: solo l’admin può correggere squadre e slot.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const formations = formationsFromData(data);
          const slot = getPitchSlot(mode, slotId, formations);
          if (!slot) throw new Error('Slot non valido per questa partita.');
          const attendance = mapAttendance(data.attendance);
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          const selectedPlayerIds = selectedFromAttendance(mode, guestCount, attendance);
          if (!selectedPlayerIds.includes(playerId)) {
            throw new Error(
              actor.uid === playerId
                ? 'Sei in lista d’attesa: potrai scegliere uno slot quando sarai convocato.'
                : 'Questo giocatore è in lista d’attesa e non può occupare uno slot.',
            );
          }
          const currentSlots = slotRecord(data.slotOverrides, mode, formations);
          const currentGuestSlots = guestSlotRecord(data.guestSlotOverrides, mode, formations);
          if (
            isPitchSlotExplicitlyOccupied(
              { slotOverrides: currentSlots, guestSlotOverrides: currentGuestSlots },
              slot.id,
              { kind: 'player', playerId, label: playerId },
            )
          ) {
            throw new Error('Questo slot è già occupato. Scegline uno libero.');
          }
          transaction.update(ref, {
            slotOverrides: nextSlotOverrides(currentSlots, playerId, slot.id),
            roleOverrides: nextRoleOverrides(roleRecord(data.roleOverrides), playerId, slot.role),
            ...(data.resultEntered === true
              ? {
                  teamAssignments: {
                    ...teamRecord(data.teamAssignments),
                    [playerId]: slot.team === 'black' ? 'teamB' : 'teamA',
                  },
                  goalsOverrideReason: '',
                  notificationVersion: nextNotificationVersion(data),
                }
              : {}),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async setGuestSlot(matchId, guestId, slotId) {
        const actor = await currentActor();
        const guestIndex = guestIndexFromId(guestId);
        if (!guestIndex) throw new Error('Esterno non valido.');
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          // Tutti i membri spostano esterni prima della partita;
          // dopo, solo admin corregge squadre/slot.
          if (data.status !== 'scheduled' || (matchIsEnded(data) && !isAdminEmail(actor.email))) {
            throw new Error('La partita è terminata: solo l’admin può correggere squadre e slot.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          if (mode !== '5v5') throw new Error('Gli esterni temporanei valgono solo nel 5v5.');
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          if (guestIndex > guestCount) throw new Error('Questo esterno non è più in partita.');
          const formations = formationsFromData(data);
          const slot = getPitchSlot(mode, slotId, formations);
          if (!slot) throw new Error('Slot non valido per questa partita.');
          const currentSlots = slotRecord(data.slotOverrides, mode, formations);
          const currentGuestSlots = guestSlotRecord(data.guestSlotOverrides, mode, formations);
          if (
            isPitchSlotExplicitlyOccupied(
              { slotOverrides: currentSlots, guestSlotOverrides: currentGuestSlots },
              slot.id,
              { kind: 'guest', guestId, guestIndex, label: `Esterno ${guestIndex}` },
            )
          ) {
            throw new Error('Questo slot è già occupato. Scegline uno libero.');
          }
          transaction.update(ref, {
            guestSlotOverrides: nextGuestSlotOverrides(currentGuestSlots, guestId, slot.id),
            ...(data.resultEntered === true
              ? {
                  teamAssignments: {
                    ...teamRecord(data.teamAssignments),
                    [guestId]: slot.team === 'black' ? 'teamB' : 'teamA',
                  },
                  goalsOverrideReason: '',
                  notificationVersion: nextNotificationVersion(data),
                }
              : {}),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async applyBalancedTeams(matchId, proposal: BalancedTeamsProposal) {
        const actor = await currentActor();
        await assertNoTestAccountUids(Object.keys(proposal.slotOverrides), 'includere FlegreaTester nelle squadre equilibrate');
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (data.status !== 'scheduled' || (matchIsEnded(data) && !isAdminEmail(actor.email))) {
            throw new Error('La partita è terminata: solo l’admin può correggere squadre e slot.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          if (mode !== '5v5') throw new Error('Le squadre equilibrate valgono solo nel 5v5.');
          const attendance = mapAttendance(data.attendance);
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          const selectedPlayerIds = selectedFromAttendance(mode, guestCount, attendance);
          const proposalPlayerIds = Object.keys(proposal.slotOverrides).sort();
          if (JSON.stringify(proposalPlayerIds) !== JSON.stringify([...selectedPlayerIds].sort())) {
            throw new Error('Convocati cambiati: rigenera la proposta squadre equilibrate.');
          }
          const expectedGuestIds = Array.from({ length: guestCount }, (_, i) => `guest-${i + 1}`).sort();
          if (JSON.stringify(Object.keys(proposal.guestSlotOverrides).sort()) !== JSON.stringify(expectedGuestIds)) {
            throw new Error('Esterni cambiati: rigenera la proposta squadre equilibrate.');
          }
          const formations = formationsFromData(data);
          const canonicalProposalSlots = slotRecord(proposal.slotOverrides, mode, formations);
          const canonicalProposalGuestSlots = guestSlotRecord(
            proposal.guestSlotOverrides,
            mode,
            formations,
          );
          const allSlotIds = [
            ...Object.values(canonicalProposalSlots),
            ...Object.values(canonicalProposalGuestSlots),
          ];
          const allIdentities = allSlotIds.map((slotId) => pitchSlotIdentity(slotId));
          if (
            Object.keys(canonicalProposalSlots).length !== proposalPlayerIds.length ||
            Object.keys(canonicalProposalGuestSlots).length !== expectedGuestIds.length ||
            new Set(allSlotIds).size !== allSlotIds.length ||
            allIdentities.some((identity) => !identity)
          ) {
            throw new Error('Proposta squadre non valida: rigenerala.');
          }
          const roleOverrides: Record<string, Role> = {};
          for (const [playerId, slotId] of Object.entries(canonicalProposalSlots)) {
            const slot = getPitchSlot(mode, slotId, formations);
            if (slot) roleOverrides[playerId] = slot.role;
          }
          transaction.update(ref, {
            slotOverrides: canonicalProposalSlots,
            guestSlotOverrides: canonicalProposalGuestSlots,
            roleOverrides,
            ...(data.resultEntered === true
              ? {
                  teamAssignments: Object.fromEntries(
                    Object.entries({ ...canonicalProposalSlots, ...canonicalProposalGuestSlots }).map(
                      ([occupantId, slotId]) => [
                        occupantId,
                        getPitchSlot(mode, slotId, formations)?.team === 'black' ? 'teamB' : 'teamA',
                      ],
                    ),
                  ),
                  goalsOverrideReason: '',
                  notificationVersion: nextNotificationVersion(data),
                }
              : {}),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async setMatchFormation(matchId, team: PitchTeam, formation) {
        const actor = await currentActor();
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          assertCanManageMatch(data, actor, 'modificare il modulo');
          if (data.status !== 'scheduled' || (matchIsEnded(data) && !isAdminEmail(actor.email))) {
            throw new Error('La partita è terminata: solo l’admin può correggere il modulo.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          if (mode === '5v5' && team === 'brotherhood') {
            throw new Error('Nel 5v5 scegli il modulo di Bianchi o Neri.');
          }
          if (mode === '8v8' && team !== 'brotherhood') {
            throw new Error('Nell’8v8 scegli il modulo Brotherhood.');
          }
          if (mode === '5v5' && !isFiveFormation(formation)) {
            throw new Error('Modulo 5v5 non valido.');
          }
          if (mode === '8v8' && !isEightFormation(formation)) {
            throw new Error('Modulo 8v8 non valido.');
          }
          const previous = getMatchFormations(formationsFromData(data));
          const next = {
            ...previous,
            ...(team === 'white'
              ? { whiteFormation: formation }
              : team === 'black'
                ? { blackFormation: formation }
                : { brotherhoodFormation: formation }),
          } as typeof previous;
          const remapped = remapSlotOverridesForFormationChange({
            mode,
            team,
            previous,
            next,
            slotOverrides: slotRecord(data.slotOverrides, mode, previous),
            guestSlotOverrides: guestSlotRecord(data.guestSlotOverrides, mode, previous),
            roleOverrides: roleRecord(data.roleOverrides),
          });
          transaction.update(ref, {
            whiteFormation: next.whiteFormation,
            blackFormation: next.blackFormation,
            brotherhoodFormation: next.brotherhoodFormation,
            slotOverrides: remapped.slotOverrides,
            guestSlotOverrides: remapped.guestSlotOverrides,
            roleOverrides: remapped.roleOverrides,
            ...(data.resultEntered === true
              ? {
                  goalsOverrideReason: '',
                  notificationVersion: nextNotificationVersion(data),
                }
              : {}),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async updateMatchDetails(matchId, input) {
        const actor = await currentActor();
        const validated = validateMatchEdit(input);
        if (!validated.ok) throw new Error(validated.error);
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (!canEditMatch(matchManagerSource(data), actor.uid, actor.email)) {
            throw new Error(
              data.status === 'completed'
                ? 'La partita è conclusa: solo l’admin può modificarla.'
                : 'Solo chi ha creato la partita o l’admin può modificarla.',
            );
          }
          const changed =
            data.isoDate !== validated.value.isoDate ||
            data.time !== validated.value.time ||
            data.location !== validated.value.location;
          transaction.update(ref, {
            isoDate: validated.value.isoDate,
            dateLabel: validated.value.dateLabel,
            time: validated.value.time,
            location: validated.value.location,
            pricePerPerson:
              validated.value.pricePerPerson && validated.value.pricePerPerson > 0
                ? validated.value.pricePerPerson
                : deleteField(),
            ...(changed
              ? { notificationVersion: nextNotificationVersion(data) }
              : {}),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async deleteMatch(matchId) {
        const actor = await currentActor();
        if (!canDeleteMatch(actor.email) || !isAdminEmail(actor.email)) {
          throw new Error('Solo l’admin può eliminare una partita.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        const snapshot = await getDoc(ref);
        if (!snapshot.exists()) throw new Error('Partita non trovata.');
        const [votesSnapshot, awardVotesSnapshot, eventsSnapshot] = await Promise.all([
          getDocs(collection(db, 'matches', matchId, 'votes')),
          getDocs(collection(db, 'matches', matchId, 'awardVotes')),
          getDocs(query(collection(db, 'notificationEvents'), where('matchId', '==', matchId))),
        ]);
        const batch = writeBatch(db);
        votesSnapshot.docs.forEach((voteDoc) => batch.delete(voteDoc.ref));
        awardVotesSnapshot.docs.forEach((voteDoc) => batch.delete(voteDoc.ref));
        // Dedupe push collegati (tutti i tipi/versioni): niente orfani.
        eventsSnapshot.docs.forEach((eventDoc) => batch.delete(eventDoc.ref));
        batch.delete(ref);
        await batch.commit();
      },

      async setYoutubeLinks(matchId, links) {
        const actor = await currentActor();
        if (!canEditYoutubeLinks(actor.email)) {
          throw new Error('Solo Antonio può aggiungere o modificare i video YouTube.');
        }
        const safeLinks = sanitizeYoutubeLinks(links);
        if (safeLinks.length !== links.length) {
          throw new Error('Uno dei link YouTube non è valido o è duplicato.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          transaction.update(ref, {
            youtubeLinks: safeLinks,
            updatedAt: serverTimestamp(),
          });
        });
      },

      async saveResult(matchId, result) {
        let tabellinoReady = false;
        let resultEnteredNow = false;
        const actor = await currentActor();
        const scoreError = validateScore(result.score);
        if (scoreError) throw new Error(scoreError);
        if (result.goalsByUser && !canCorrectAllGoals(actor.email)) {
          throw new Error('Solo l’admin Domenico può correggere i gol di tutti.');
        }
        await assertNoTestAccountUids(
          [
            ...result.playedPlayerIds,
            ...Object.keys(result.teamAssignments),
            ...Object.keys(result.goalsByUser ?? {}),
            ...Object.keys(result.ownGoalsByUser ?? {}),
            ...Object.keys(result.savesByUser ?? {}),
            ...Object.keys(result.penaltySavesByUser ?? {}),
          ],
          'includere FlegreaTester nel risultato/pagelle',
        );
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (
            !canEnterResult(
              { createdBy: stringValue(data.createdBy) },
              actor.uid,
              actor.email,
            )
          ) {
            throw new Error(
              'Solo chi ha creato la partita o l’admin Domenico può segnare il risultato.',
            );
          }
          if (data.status !== 'scheduled') {
            throw new Error(
              'Le pagelle sono già aperte o chiuse: il risultato si corregge dalla sezione Admin.',
            );
          }
          if (!matchIsEnded(data)) {
            throw new Error('La partita non è ancora terminata.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          const attendance = mapAttendance(data.attendance);
          const playedPlayerIds = [...new Set(result.playedPlayerIds)].filter((id) =>
            attendance.in.includes(id),
          );
          if (playedPlayerIds.length === 0) {
            throw new Error('Seleziona almeno un giocatore che ha giocato.');
          }
          if (playedPlayerIds.length > getMemberCapacity(mode, guestCount)) {
            throw new Error('Troppi giocanti selezionati per il formato della partita.');
          }
          const guestIds = guestIdsForMatch({ mode, guestCount });
          const teamAssignments: Record<string, TeamSide> = {};
          for (const id of [...playedPlayerIds, ...guestIds]) {
            const side = result.teamAssignments[id];
            teamAssignments[id] =
              mode === '5v5' && side === 'teamB' ? 'teamB' : 'teamA';
          }
          // Dichiarazioni esistenti restano; admin può correggerle tutte.
          const existingGoals = numberRecord(data.goalsByUser);
          const goalsByUser: Record<string, number> = {};
          for (const id of playedPlayerIds) {
            if (result.goalsByUser && id in result.goalsByUser) {
              const check = validateOwnGoals(
                result.goalsByUser[id],
                result.score[teamAssignments[id]],
              );
              if (!check.ok) throw new Error(check.error);
              goalsByUser[id] = check.value;
            } else if (id in existingGoals) {
              goalsByUser[id] = existingGoals[id];
            }
          }
          const existingOwnGoals = numberRecord(data.ownGoalsByUser);
          const ownGoalsByUser: Record<string, number> = {};
          for (const id of playedPlayerIds) {
            const provided = result.ownGoalsByUser?.[id] ?? existingOwnGoals[id];
            if (provided === undefined) continue;
            const opponentSide: TeamSide = teamAssignments[id] === 'teamA' ? 'teamB' : 'teamA';
            const check = validateOwnGoalCount(provided, result.score[opponentSide]);
            if (!check.ok) throw new Error(check.error);
            ownGoalsByUser[id] = check.value;
          }
          const existingGuestGoals = numberRecord(data.guestGoalsByGuest);
          const guestGoalsByGuest: Record<string, number> = {};
          for (const guestId of guestIds) {
            const provided = result.guestGoalsByGuest?.[guestId];
            const goals = provided ?? existingGuestGoals[guestId];
            if (goals === undefined) continue;
            const check = validateOwnGoals(goals, result.score[teamAssignments[guestId]]);
            if (!check.ok) throw new Error(check.error);
            guestGoalsByGuest[guestId] = check.value;
          }
          const existingGuestOwnGoals = numberRecord(data.guestOwnGoalsByGuest);
          const guestOwnGoalsByGuest: Record<string, number> = {};
          for (const guestId of guestIds) {
            const provided = result.guestOwnGoalsByGuest?.[guestId] ?? existingGuestOwnGoals[guestId];
            if (provided === undefined) continue;
            const opponentSide: TeamSide = teamAssignments[guestId] === 'teamA' ? 'teamB' : 'teamA';
            const check = validateOwnGoalCount(provided, result.score[opponentSide]);
            if (!check.ok) throw new Error(check.error);
            guestOwnGoalsByGuest[guestId] = check.value;
          }
          const goalkeeperMaps = goalkeeperMapsFromInput(
            result.savesByUser,
            result.penaltySavesByUser,
            playedPlayerIds,
            numberRecord(data.savesByUser),
            numberRecord(data.penaltySavesByUser),
          );
          const goalkeeperIds = [
            ...new Set([
              ...Object.keys(goalkeeperMaps.savesByUser),
              ...Object.keys(goalkeeperMaps.penaltySavesByUser),
            ]),
          ];
          const goalkeeperSnapshots = await Promise.all(
            goalkeeperIds.map((goalkeeperId) =>
              transaction.get(doc(db, 'users', goalkeeperId)),
            ),
          );
          if (
            goalkeeperSnapshots.some(
              (goalkeeperSnapshot) =>
                !goalkeeperSnapshot.exists() ||
                goalkeeperSnapshot.data().isFixedGoalkeeper !== true,
            )
          ) {
            throw new Error(
              'Parate clamorose e rigori valgono solo per i portieri fissi designati.',
            );
          }
          const previousDeclarationIds = stringArray(data.goalDeclarationPlayerIds);
          const goalDeclarationPlayerIds = playedPlayerIds.filter(
            (id) =>
              previousDeclarationIds.includes(id) ||
              id in existingGoals ||
              Boolean(result.goalsByUser && id in result.goalsByUser),
          );
          const resultEnteredAtMs =
            timestampMs(data.resultEnteredAt) ?? Date.now();
          const nextCheck = checkResultGoals(
            {
              mode,
              status: 'scheduled',
              attendance,
              playedPlayerIds,
              selectedPlayerIds: selectedFromAttendance(mode, guestCount, attendance),
              guestCount,
              score: result.score,
              goalsByUser,
              ownGoalsByUser,
              guestGoalsByGuest,
              guestOwnGoalsByGuest,
              teamAssignments,
              resultEntered: true,
              resultEnteredAtMs,
              goalDeclarationPlayerIds,
            },
            teamAssignments,
          );
          resultEnteredNow =
            data.resultEntered !== true || !data.resultEnteredAt;
          tabellinoReady =
            !resultCheckFromData(data).readyToOpenVoting &&
            nextCheck.readyToOpenVoting;
          transaction.update(ref, {
            score: { teamA: result.score.teamA, teamB: result.score.teamB },
            resultEntered: true,
            resultEnteredAt:
              data.resultEnteredAt ?? Timestamp.fromMillis(resultEnteredAtMs),
            goalDeclarationPlayerIds,
            goalsByUser,
            ownGoalsByUser,
            guestGoalsByGuest,
            guestOwnGoalsByGuest,
            ...goalkeeperMaps,
            teamAssignments,
            goalsOverrideReason: '',
            selectedPlayerIds: selectedFromAttendance(mode, guestCount, attendance),
            playedPlayerIds,
            finalMatchVotes: {},
            votedPlayerIds: [],
            completeVoterIds: [],
            votingAutoClosed: false,
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
        return { tabellinoReady, resultEnteredNow };
      },

      async submitOwnGoals(matchId, playerId, goals, ownGoals, goalkeeper) {
        let tabellinoReady = false;
        const actor = await currentActor();
        if (actor.uid !== playerId) {
          throw new Error('Puoi segnare solo i tuoi gol e autogol.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (data.status !== 'scheduled') {
            throw new Error('Le pagelle sono aperte: gol e autogol non si possono più modificare.');
          }
          if (data.resultEntered !== true) {
            throw new Error(
              'Aspetta che il creatore o l’admin segnino il risultato, poi dichiara i tuoi gol e autogol.',
            );
          }
          const playedPlayerIds = Array.isArray(data.playedPlayerIds)
            ? stringArray(data.playedPlayerIds)
            : [];
          if (!playedPlayerIds.includes(playerId)) {
            throw new Error('Non risulti tra chi ha giocato questa partita.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const assignments = teamRecord(data.teamAssignments);
          const side: TeamSide = mode === '5v5' && assignments[playerId] === 'teamB'
            ? 'teamB'
            : 'teamA';
          const score =
            typeof data.score === 'object' && data.score !== null
              ? (data.score as Record<string, unknown>)
              : {};
          const check = validateOwnGoals(goals, numberValue(score[side]));
          if (!check.ok) throw new Error(check.error);
          const opponentSide: TeamSide = side === 'teamA' ? 'teamB' : 'teamA';
          const ownGoalCheck = validateOwnGoalCount(
            ownGoals,
            numberValue(score[opponentSide]),
          );
          if (!ownGoalCheck.ok) throw new Error(ownGoalCheck.error);
          const profileSnapshot = await transaction.get(doc(db, 'users', playerId));
          const isFixedGoalkeeper =
            profileSnapshot.exists() &&
            profileSnapshot.data().isFixedGoalkeeper === true;
          if (goalkeeper && !isFixedGoalkeeper) {
            throw new Error('Solo un portiere fisso designato può dichiarare parate clamorose e rigori parati.');
          }
          const goalkeeperCheck = goalkeeper
            ? validateGoalkeeperDeclaration(goalkeeper.saves, goalkeeper.penaltySaves)
            : null;
          if (goalkeeperCheck && !goalkeeperCheck.ok) {
            throw new Error(goalkeeperCheck.error);
          }
          const wasReady = resultCheckFromData(data).readyToOpenVoting;
          const nextGoals = { ...numberRecord(data.goalsByUser), [playerId]: check.value };
          const nextOwnGoals = {
            ...numberRecord(data.ownGoalsByUser),
            [playerId]: ownGoalCheck.value,
          };
          // Portiere fisso: conferma esplicita anche parate/rigori a 0.
          const nextSaves = isFixedGoalkeeper
            ? {
                ...numberRecord(data.savesByUser),
                [playerId]: goalkeeperCheck?.ok ? goalkeeperCheck.saves : 0,
              }
            : numberRecord(data.savesByUser);
          const nextPenaltySaves = isFixedGoalkeeper
            ? {
                ...numberRecord(data.penaltySavesByUser),
                [playerId]: goalkeeperCheck?.ok ? goalkeeperCheck.penaltySaves : 0,
              }
            : numberRecord(data.penaltySavesByUser);
          const goalDeclarationPlayerIds = [
            ...new Set([
              ...stringArray(data.goalDeclarationPlayerIds),
              playerId,
            ]),
          ].filter((id) => playedPlayerIds.includes(id));
          const nextData = {
            ...data,
            goalsByUser: nextGoals,
            ownGoalsByUser: nextOwnGoals,
            savesByUser: nextSaves,
            penaltySavesByUser: nextPenaltySaves,
            goalDeclarationPlayerIds,
          };
          tabellinoReady = !wasReady && resultCheckFromData(nextData).readyToOpenVoting;
          transaction.update(ref, {
            goalsByUser: nextGoals,
            ownGoalsByUser: nextOwnGoals,
            savesByUser: nextSaves,
            penaltySavesByUser: nextPenaltySaves,
            goalDeclarationPlayerIds,
            ...(tabellinoReady
              ? { notificationVersion: nextNotificationVersion(data) }
              : {}),
            updatedAt: serverTimestamp(),
          });
        });
        return { tabellinoReady };
      },

      async adminCorrectGoals(matchId, goalsByUserInput, guestGoalsInput, ownGoalsInput, guestOwnGoalsInput, goalkeeper) {
        const actor = await currentActor();
        if (!canCorrectAllGoals(actor.email)) {
          throw new Error('Solo l’admin Domenico può correggere i gol di tutti.');
        }
        await assertNoTestAccountUids(
          [
            ...Object.keys(goalsByUserInput),
            ...Object.keys(ownGoalsInput),
            ...Object.keys(goalkeeper?.savesByUser ?? {}),
            ...Object.keys(goalkeeper?.penaltySavesByUser ?? {}),
          ],
          'correggere dati giocatore di FlegreaTester',
        );
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (data.resultEntered !== true && data.status === 'scheduled') {
            throw new Error('Segna prima il risultato, poi correggi gol e autogol.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          const playedPlayerIds = getPlayedPlayerIds({
            attendance: mapAttendance(data.attendance),
            playedPlayerIds: Array.isArray(data.playedPlayerIds)
              ? stringArray(data.playedPlayerIds)
              : undefined,
            selectedPlayerIds: Array.isArray(data.selectedPlayerIds)
              ? stringArray(data.selectedPlayerIds)
              : undefined,
          });
          const assignments = teamRecord(data.teamAssignments);
          const score =
            typeof data.score === 'object' && data.score !== null
              ? (data.score as Record<string, unknown>)
              : {};
          const goalsByUser: Record<string, number> = {};
          for (const id of playedPlayerIds) {
            const side: TeamSide = mode === '5v5' && assignments[id] === 'teamB'
              ? 'teamB'
              : 'teamA';
            const check = validateOwnGoals(
              goalsByUserInput[id] ?? numberRecord(data.goalsByUser)[id] ?? 0,
              numberValue(score[side]),
            );
            if (!check.ok) throw new Error(check.error);
            goalsByUser[id] = check.value;
          }
          const ownGoalsByUser: Record<string, number> = {};
          for (const id of playedPlayerIds) {
            const side: TeamSide = mode === '5v5' && assignments[id] === 'teamB'
              ? 'teamB'
              : 'teamA';
            const opponentSide: TeamSide = side === 'teamA' ? 'teamB' : 'teamA';
            const check = validateOwnGoalCount(
              ownGoalsInput[id] ?? numberRecord(data.ownGoalsByUser)[id] ?? 0,
              numberValue(score[opponentSide]),
            );
            if (!check.ok) throw new Error(check.error);
            ownGoalsByUser[id] = check.value;
          }
          const guestGoalsByGuest: Record<string, number> = {};
          for (const guestId of guestIdsForMatch({ mode, guestCount })) {
            const side: TeamSide = assignments[guestId] === 'teamB' ? 'teamB' : 'teamA';
            const check = validateOwnGoals(
              guestGoalsInput[guestId] ?? numberRecord(data.guestGoalsByGuest)[guestId] ?? 0,
              numberValue(score[side]),
            );
            if (!check.ok) throw new Error(check.error);
            guestGoalsByGuest[guestId] = check.value;
          }
          const guestOwnGoalsByGuest: Record<string, number> = {};
          for (const guestId of guestIdsForMatch({ mode, guestCount })) {
            const side: TeamSide = assignments[guestId] === 'teamB' ? 'teamB' : 'teamA';
            const opponentSide: TeamSide = side === 'teamA' ? 'teamB' : 'teamA';
            const check = validateOwnGoalCount(
              guestOwnGoalsInput[guestId] ?? numberRecord(data.guestOwnGoalsByGuest)[guestId] ?? 0,
              numberValue(score[opponentSide]),
            );
            if (!check.ok) throw new Error(check.error);
            guestOwnGoalsByGuest[guestId] = check.value;
          }
          const goalkeeperMaps = goalkeeperMapsFromInput(
            goalkeeper?.savesByUser,
            goalkeeper?.penaltySavesByUser,
            playedPlayerIds,
            numberRecord(data.savesByUser),
            numberRecord(data.penaltySavesByUser),
          );
          const goalkeeperIds = [
            ...new Set([
              ...Object.keys(goalkeeperMaps.savesByUser),
              ...Object.keys(goalkeeperMaps.penaltySavesByUser),
            ]),
          ];
          const goalkeeperSnapshots = await Promise.all(
            goalkeeperIds.map((goalkeeperId) =>
              transaction.get(doc(db, 'users', goalkeeperId)),
            ),
          );
          if (
            goalkeeperSnapshots.some(
              (goalkeeperSnapshot) =>
                !goalkeeperSnapshot.exists() ||
                goalkeeperSnapshot.data().isFixedGoalkeeper !== true,
            )
          ) {
            throw new Error(
              'Parate clamorose e rigori valgono solo per i portieri fissi designati.',
            );
          }
          transaction.update(ref, {
            goalsByUser,
            ownGoalsByUser,
            guestGoalsByGuest,
            guestOwnGoalsByGuest,
            ...goalkeeperMaps,
            goalDeclarationPlayerIds: playedPlayerIds,
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async correctOwnGoals(matchId, ownGoalsInput, guestOwnGoalsInput) {
        const actor = await currentActor();
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (
            !canEnterResult(
              { createdBy: stringValue(data.createdBy) },
              actor.uid,
              actor.email,
            )
          ) {
            throw new Error(
              'Solo chi ha creato la partita o l’admin Domenico può correggere gli autogol.',
            );
          }
          if (data.resultEntered !== true && data.status === 'scheduled') {
            throw new Error('Segna prima il risultato, poi correggi gli autogol.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const playedPlayerIds = getPlayedPlayerIds({
            attendance: mapAttendance(data.attendance),
            playedPlayerIds: Array.isArray(data.playedPlayerIds)
              ? stringArray(data.playedPlayerIds)
              : undefined,
            selectedPlayerIds: Array.isArray(data.selectedPlayerIds)
              ? stringArray(data.selectedPlayerIds)
              : undefined,
          });
          const assignments = teamRecord(data.teamAssignments);
          const score =
            typeof data.score === 'object' && data.score !== null
              ? (data.score as Record<string, unknown>)
              : {};
          const ownGoalsByUser: Record<string, number> = {};
          for (const id of playedPlayerIds) {
            const side: TeamSide = mode === '5v5' && assignments[id] === 'teamB'
              ? 'teamB'
              : 'teamA';
            const opponentSide: TeamSide = side === 'teamA' ? 'teamB' : 'teamA';
            const check = validateOwnGoalCount(
              ownGoalsInput[id] ?? numberRecord(data.ownGoalsByUser)[id] ?? 0,
              numberValue(score[opponentSide]),
            );
            if (!check.ok) throw new Error(check.error);
            ownGoalsByUser[id] = check.value;
          }
          const guestOwnGoalsByGuest: Record<string, number> = {};
          for (const guestId of guestIdsForMatch({
            mode,
            guestCount: Math.min(5, Math.max(0, numberValue(data.guestCount))),
          })) {
            const side: TeamSide = assignments[guestId] === 'teamB' ? 'teamB' : 'teamA';
            const opponentSide: TeamSide = side === 'teamA' ? 'teamB' : 'teamA';
            const check = validateOwnGoalCount(
              guestOwnGoalsInput[guestId] ?? numberRecord(data.guestOwnGoalsByGuest)[guestId] ?? 0,
              numberValue(score[opponentSide]),
            );
            if (!check.ok) throw new Error(check.error);
            guestOwnGoalsByGuest[guestId] = check.value;
          }
          transaction.update(ref, {
            ownGoalsByUser,
            guestOwnGoalsByGuest,
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async openVoting(matchId, votingDurationHours, goalsOverrideReason) {
        const actor = await currentActor();
        if (!canManageVoting(actor.email)) {
          throw new Error('Solo l’admin Domenico può aprire le pagelle.');
        }
        const deadlineMs = votingDeadlineFromHours(Date.now(), votingDurationHours);
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (data.status !== 'scheduled') {
            throw new Error('Le pagelle di questa partita sono già aperte o chiuse.');
          }
          if (!matchIsEnded(data)) {
            throw new Error('La partita non è ancora terminata.');
          }
          const check = resultCheckFromData(data);
          const overrideReason = goalsOverrideReason?.trim().replace(/\s+/g, ' ') ?? '';
          if (!check.readyToOpenVoting && overrideReason.length < 3) {
            throw new Error(
              `Pagelle non apribili: ${check.blockers.join(' ') || 'gol non quadrano.'} L’admin può sbloccare solo con un motivo visibile.`,
            );
          }
          if (!check.resultEntered) {
            throw new Error('Segna prima il risultato: lo sblocco non sostituisce il tabellino.');
          }
          transaction.update(ref, {
            status: 'voting',
            goalsOverrideReason: check.readyToOpenVoting ? '' : overrideReason.slice(0, 240),
            finalMatchVotes: {},
            votedPlayerIds: [],
            completeVoterIds: [],
            votingAutoClosed: false,
            votingDeadlineAt: Timestamp.fromMillis(deadlineMs),
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminSetAttendance(matchId, playerId, status) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) {
          throw new Error('Solo l’admin Domenico può segnare forfait e presenze altrui.');
        }
        await assertNoTestAccountUids([playerId], 'inserire FlegreaTester in partita');
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (data.status !== 'scheduled') {
            throw new Error('Pagelle aperte/chiuse: correggi presenze dalla correzione admin completa.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          // 'in' da admin = inserimento manuale: testa della coda,
          // convocato subito anche senza la sua conferma.
          const attendance =
            status === 'in'
              ? adminInsertAttendance(mapAttendance(data.attendance), playerId)
              : status === 'none'
                ? adminRemoveAttendance(mapAttendance(data.attendance), playerId)
                : nextAttendance(mapAttendance(data.attendance), playerId, status);
          const playedPlayerIds = (Array.isArray(data.playedPlayerIds)
            ? stringArray(data.playedPlayerIds)
            : []
          ).filter((id) => attendance.in.includes(id));
          const goalsByUser = Object.fromEntries(
            Object.entries(numberRecord(data.goalsByUser)).filter(([id]) =>
              playedPlayerIds.includes(id),
            ),
          );
          const ownGoalsByUser = Object.fromEntries(
            Object.entries(numberRecord(data.ownGoalsByUser)).filter(([id]) =>
              playedPlayerIds.includes(id),
            ),
          );
          const savesByUser = Object.fromEntries(
            Object.entries(numberRecord(data.savesByUser)).filter(([id]) =>
              playedPlayerIds.includes(id),
            ),
          );
          const penaltySavesByUser = Object.fromEntries(
            Object.entries(numberRecord(data.penaltySavesByUser)).filter(([id]) =>
              playedPlayerIds.includes(id),
            ),
          );
          const teamAssignments = Object.fromEntries(
            Object.entries(teamRecord(data.teamAssignments)).filter(
              ([id]) => playedPlayerIds.includes(id) || id.startsWith('guest-'),
            ),
          );
          transaction.update(ref, {
            attendance,
            selectedPlayerIds: selectedFromAttendance(mode, guestCount, attendance),
            playedPlayerIds,
            goalsByUser,
            ownGoalsByUser,
            savesByUser,
            penaltySavesByUser,
            teamAssignments,
            goalsOverrideReason: '',
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminExtendVoting(matchId, extraHours) {
        const actor = await currentActor();
        if (!canManageVoting(actor.email)) {
          throw new Error('Solo l’admin Domenico può prorogare le pagelle.');
        }
        if (!Number.isInteger(extraHours) || extraHours < 1 || extraHours > 12) {
          throw new Error('Proroga pagelle: scegli da 1 a 12 ore.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (data.status !== 'voting') {
            throw new Error('Le pagelle non sono aperte.');
          }
          if ((timestampMs(data.votingDeadlineAt) ?? Infinity) <= Date.now()) {
            throw new Error('Pagelle scadute e finalizzate automaticamente: riaprile da Admin avanzato se serve.');
          }
          const nowMs = Date.now();
          const currentDeadline = timestampMs(data.votingDeadlineAt) ?? nowMs;
          const nextDeadline = Math.min(
            nowMs + 24 * 3600000,
            Math.max(nowMs, currentDeadline) + extraHours * 3600000,
          );
          transaction.update(ref, {
            votingDeadlineAt: Timestamp.fromMillis(nextDeadline),
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminDeleteVoterVotes(matchId, voterUid) {
        const actor = await currentActor();
        if (!canManageVoting(actor.email)) {
          throw new Error('Solo l’admin Domenico può azzerare i voti di un giocatore.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        const snapshot = await getDoc(ref);
        if (!snapshot.exists()) throw new Error('Partita non trovata.');
        if (
          snapshot.data().status !== 'voting' ||
          (timestampMs(snapshot.data().votingDeadlineAt) ?? Infinity) <= Date.now()
        ) {
          throw new Error('I singoli voti si azzerano solo a pagelle aperte non scadute.');
        }
        const votesSnapshot = await getDocs(
          query(
            collection(db, 'matches', matchId, 'votes'),
            where('voterUid', '==', voterUid),
          ),
        );
        const batch = writeBatch(db);
        votesSnapshot.docs.forEach((voteDoc) => batch.delete(voteDoc.ref));
        batch.delete(doc(db, 'matches', matchId, 'awardVotes', voterUid));
        batch.update(ref, {
          votedPlayerIds: (Array.isArray(snapshot.data().votedPlayerIds)
            ? stringArray(snapshot.data().votedPlayerIds)
            : []
          ).filter((id) => id !== voterUid),
          completeVoterIds: (Array.isArray(snapshot.data().completeVoterIds)
            ? stringArray(snapshot.data().completeVoterIds)
            : []
          ).filter((id) => id !== voterUid),
          votingAutoClosed: false,
          notificationVersion: nextNotificationVersion(snapshot.data()),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      },

      async submitVotes(matchId, voterId, votes) {
        const actor = await currentActor();
        if (actor.uid !== voterId) throw new Error('Puoi votare solo a tuo nome.');
        await assertNoTestAccountUids(Object.keys(votes), 'votare FlegreaTester nelle pagelle');
        const db = getFirebaseDb();
        const matchRef = doc(db, 'matches', matchId);
        const votesRef = collection(db, 'matches', matchId, 'votes');
        let autoClosed = false;
        await runTransaction(db, async (transaction) => {
          const matchSnapshot = await transaction.get(matchRef);
          if (!matchSnapshot.exists()) throw new Error('Partita non trovata.');
          const matchData = matchSnapshot.data();
          if (matchData.status !== 'voting') {
            throw new Error('Le pagelle non sono aperte.');
          }
          const deadlineMs = timestampMs(matchData.votingDeadlineAt);
          if (deadlineMs !== undefined && deadlineMs <= Date.now()) {
            throw new Error('Scadenza pagelle raggiunta: i voti sono chiusi.');
          }
          const attendance = mapAttendance(matchData.attendance);
          const playedPlayerIds = getPlayedPlayerIds({
            attendance,
            playedPlayerIds: Array.isArray(matchData.playedPlayerIds)
              ? stringArray(matchData.playedPlayerIds)
              : undefined,
            selectedPlayerIds: Array.isArray(matchData.selectedPlayerIds)
              ? stringArray(matchData.selectedPlayerIds)
              : undefined,
          });
          if (!playedPlayerIds.includes(voterId)) {
            throw new Error('Non hai giocato questa partita, quindi non puoi votare.');
          }
          const entries = Object.entries(votes).filter(
            ([targetUid]) => targetUid !== voterId && playedPlayerIds.includes(targetUid),
          );
          if (entries.length === 0) throw new Error('Nessun voto valido da inviare.');
          const targetIds = playedPlayerIds.filter((id) => id !== voterId);
          const existingVoteSnapshots = await Promise.all(
            targetIds.map((targetUid) =>
              transaction.get(doc(votesRef, `${voterId}_${targetUid}`)),
            ),
          );
          const existingTargets = new Set(
            targetIds.filter((_, index) => existingVoteSnapshots[index]?.exists()),
          );
          entries.forEach(([targetUid, vote]) => {
            const safeVote = Math.min(10, Math.max(4, Math.round(vote * 2) / 2));
            transaction.set(
              doc(votesRef, `${voterId}_${targetUid}`),
              {
                voterUid: voterId,
                targetUid,
                vote: safeVote,
                ...(existingTargets.has(targetUid)
                  ? {}
                  : { createdAt: serverTimestamp() }),
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
          });
          const coveredTargets = new Set([
            ...existingTargets,
            ...entries.map(([targetUid]) => targetUid),
          ]);
          const callerComplete =
            targetIds.length > 0 && targetIds.every((id) => coveredTargets.has(id));
          const previousVoted = Array.isArray(matchData.votedPlayerIds)
            ? stringArray(matchData.votedPlayerIds)
            : [];
          const nextVoted = [...new Set([...previousVoted, voterId])].filter((id) =>
            playedPlayerIds.includes(id),
          );
          const previousComplete = (
            Array.isArray(matchData.completeVoterIds)
              ? stringArray(matchData.completeVoterIds)
              : []
          ).filter((id) => playedPlayerIds.includes(id));
          const nextComplete = callerComplete
            ? [...new Set([...previousComplete, voterId])]
            : previousComplete;
          autoClosed =
            playedPlayerIds.length >= 2 &&
            nextComplete.length === playedPlayerIds.length &&
            playedPlayerIds.every((id) => nextComplete.includes(id));
          if (autoClosed) {
            // Una sola transizione voting->completed: se un altro invio
            // concorrente chiude prima, questa transazione riparte e
            // trova status=completed, quindi niente doppia chiusura.
            // finalMatchVotes resta vuoto: medie derivate dai voti.
            transaction.update(matchRef, {
              status: 'completed',
              finalMatchVotes: {},
              votedPlayerIds: playedPlayerIds,
              completeVoterIds: playedPlayerIds,
              votingAutoClosed: true,
              notificationVersion: nextNotificationVersion(matchData),
              updatedAt: serverTimestamp(),
            });
          } else {
            transaction.update(matchRef, {
              votedPlayerIds: nextVoted,
              completeVoterIds: nextComplete,
              votingAutoClosed: false,
              updatedAt: serverTimestamp(),
            });
          }
        });
        return { autoClosed };
      },

      async closeVoting(matchId) {
        const actor = await currentActor();
        if (!canManageVoting(actor.email)) {
          throw new Error('Solo l’admin Domenico può chiudere le pagelle.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        const votesRef = collection(db, 'matches', matchId, 'votes');
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          if (data.status !== 'voting') {
            throw new Error('Le pagelle di questa partita non sono aperte.');
          }
          const playedPlayerIds = getPlayedPlayerIds({
            attendance: mapAttendance(data.attendance),
            playedPlayerIds: Array.isArray(data.playedPlayerIds)
              ? stringArray(data.playedPlayerIds)
              : undefined,
            selectedPlayerIds: Array.isArray(data.selectedPlayerIds)
              ? stringArray(data.selectedPlayerIds)
              : undefined,
          });
          const voteSnapshots = await Promise.all(
            playedPlayerIds.flatMap((voterUid) =>
              playedPlayerIds
                .filter((targetUid) => targetUid !== voterUid)
                .map((targetUid) => transaction.get(doc(votesRef, `${voterUid}_${targetUid}`))),
            ),
          );
          const votes = voteSnapshots.flatMap((voteSnapshot) => {
            if (!voteSnapshot.exists()) return [];
            const voteData = voteSnapshot.data();
            return [{
              voterUid: stringValue(voteData.voterUid),
              targetUid: stringValue(voteData.targetUid),
              vote: numberValue(voteData.vote),
            }];
          });
          transaction.update(ref, {
            status: 'completed',
            finalMatchVotes: computeFinalMatchVotes(playedPlayerIds, votes),
            votedPlayerIds: submittedVoterIds(playedPlayerIds, votes),
            completeVoterIds: completeVoterIdsFromVotes(playedPlayerIds, votes),
            votingAutoClosed: false,
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async finalizeExpiredVoting(matchId) {
        await currentActor();
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        const votesRef = collection(db, 'matches', matchId, 'votes');
        return runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) return false;
          const data = snapshot.data();
          const deadlineMs = timestampMs(data.votingDeadlineAt);
          if (
            data.status !== 'voting' ||
            deadlineMs === undefined ||
            deadlineMs > Date.now()
          ) {
            return false;
          }
          const playedPlayerIds = getPlayedPlayerIds({
            attendance: mapAttendance(data.attendance),
            playedPlayerIds: Array.isArray(data.playedPlayerIds)
              ? stringArray(data.playedPlayerIds)
              : undefined,
            selectedPlayerIds: Array.isArray(data.selectedPlayerIds)
              ? stringArray(data.selectedPlayerIds)
              : undefined,
          });
          const voteSnapshots = await Promise.all(
            playedPlayerIds.flatMap((voterUid) =>
              playedPlayerIds
                .filter((targetUid) => targetUid !== voterUid)
                .map((targetUid) => transaction.get(doc(votesRef, `${voterUid}_${targetUid}`))),
            ),
          );
          const votes = voteSnapshots.flatMap((voteSnapshot) => {
            if (!voteSnapshot.exists()) return [];
            const voteData = voteSnapshot.data();
            return [{
              voterUid: stringValue(voteData.voterUid),
              targetUid: stringValue(voteData.targetUid),
              vote: numberValue(voteData.vote),
            }];
          });
          transaction.update(ref, {
            status: 'completed',
            finalMatchVotes: computeFinalMatchVotes(playedPlayerIds, votes),
            votedPlayerIds: submittedVoterIds(playedPlayerIds, votes),
            completeVoterIds: completeVoterIdsFromVotes(playedPlayerIds, votes),
            votingAutoClosed: true,
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
          return true;
        });
      },

      async adminUpdateMatchFormat(matchId, mode) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) throw new Error('Solo l’admin può cambiare formato.');
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          const status = data.status === 'voting' || data.status === 'completed' ? data.status : 'scheduled';
          if (!canAdminChangeMatchFormat({ status }, matchIsEnded(data))) {
            throw new Error('Formato modificabile solo prima della partita, finché è programmata.');
          }
          if (data.mode === mode) return;
          const attendance = mapAttendance(data.attendance);
          transaction.update(ref, {
            mode,
            guestCount: 0,
            guestSlotOverrides: {},
            slotOverrides: {},
            roleOverrides: {},
            whiteFormation: '1-1-2-1',
            blackFormation: '1-1-2-1',
            brotherhoodFormation: '1-3-2-2',
            selectedPlayerIds: selectedFromAttendance(mode, 0, attendance),
            playedPlayerIds: [],
            score: { teamA: 0, teamB: 0 },
            resultEntered: false,
            resultEnteredAt: deleteField(),
            goalDeclarationPlayerIds: [],
            goalsByUser: {},
            ownGoalsByUser: {},
            guestGoalsByGuest: {},
            guestOwnGoalsByGuest: {},
            savesByUser: {},
            penaltySavesByUser: {},
            teamAssignments: {},
            goalsOverrideReason: '',
            finalMatchVotes: {},
            votedPlayerIds: [],
            completeVoterIds: [],
            votingAutoClosed: false,
            votingDeadlineAt: deleteField(),
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminCorrectMatch(matchId, input) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) throw new Error('Solo l’admin può correggere la partita.');
        await assertNoTestAccountUids(
          [
            ...input.attendanceIn,
            ...input.playedPlayerIds,
            ...Object.keys(input.goalsByUser),
            ...Object.keys(input.ownGoalsByUser ?? {}),
            ...Object.keys(input.savesByUser ?? {}),
            ...Object.keys(input.penaltySavesByUser ?? {}),
            ...Object.keys(input.teamAssignments ?? {}),
          ],
          'includere FlegreaTester nella correzione partita',
        );
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        const votesSnapshot = await getDocs(collection(db, 'matches', matchId, 'votes'));
        const votes = votesSnapshot.docs.map((voteDoc) => {
          const data = voteDoc.data();
          return {
            voterUid: stringValue(data.voterUid),
            targetUid: stringValue(data.targetUid),
            vote: numberValue(data.vote),
          };
        });
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          const validated = validateAdminMatchCorrection({ mode, guestCount }, input);
          if (!validated.ok) throw new Error(validated.error);
          const goalkeeperIds = [
            ...new Set([
              ...Object.keys(validated.value.savesByUser),
              ...Object.keys(validated.value.penaltySavesByUser),
            ]),
          ];
          const goalkeeperSnapshots = await Promise.all(
            goalkeeperIds.map((goalkeeperId) =>
              transaction.get(doc(db, 'users', goalkeeperId)),
            ),
          );
          if (
            goalkeeperSnapshots.some(
              (goalkeeperSnapshot) =>
                !goalkeeperSnapshot.exists() ||
                goalkeeperSnapshot.data().isFixedGoalkeeper !== true,
            )
          ) {
            throw new Error(
              'Parate clamorose e rigori valgono solo per i portieri fissi designati.',
            );
          }
          const attendance = mapAttendance(data.attendance);
          const attendanceIn = validated.value.attendanceIn;
          const nextAttendance = {
            in: attendanceIn,
            maybe: attendance.maybe.filter((id) => !attendanceIn.includes(id)),
            out: attendance.out.filter((id) => !attendanceIn.includes(id)),
          };
          const playedPlayerIds = validated.value.playedPlayerIds;
          const nextValues = {
            attendance: nextAttendance,
            selectedPlayerIds: validated.value.selectedPlayerIds,
            playedPlayerIds,
            goalsByUser: validated.value.goalsByUser,
            ownGoalsByUser: validated.value.ownGoalsByUser,
            guestGoalsByGuest: validated.value.guestGoalsByGuest,
            guestOwnGoalsByGuest: validated.value.guestOwnGoalsByGuest,
            savesByUser: validated.value.savesByUser,
            penaltySavesByUser: validated.value.penaltySavesByUser,
            teamAssignments: validated.value.teamAssignments,
            goalsOverrideReason: '',
            resultEntered: true,
            goalDeclarationPlayerIds: playedPlayerIds,
            score: validated.value.score,
            finalMatchVotes:
              data.status === 'completed' ||
              (data.status === 'voting' &&
                (timestampMs(data.votingDeadlineAt) ?? Infinity) <= Date.now())
                ? computeFinalMatchVotes(playedPlayerIds, votes)
                : {},
            votedPlayerIds: submittedVoterIds(playedPlayerIds, votes),
            completeVoterIds: completeVoterIdsFromVotes(playedPlayerIds, votes),
            votingAutoClosed: false,
          };
          const currentValues = {
            attendance,
            selectedPlayerIds: Array.isArray(data.selectedPlayerIds)
              ? stringArray(data.selectedPlayerIds)
              : [],
            playedPlayerIds: Array.isArray(data.playedPlayerIds)
              ? stringArray(data.playedPlayerIds)
              : [],
            goalsByUser:
              typeof data.goalsByUser === 'object' && data.goalsByUser !== null
                ? data.goalsByUser
                : {},
            ownGoalsByUser:
              typeof data.ownGoalsByUser === 'object' && data.ownGoalsByUser !== null
                ? data.ownGoalsByUser
                : {},
            guestGoalsByGuest:
              typeof data.guestGoalsByGuest === 'object' && data.guestGoalsByGuest !== null
                ? data.guestGoalsByGuest
                : {},
            guestOwnGoalsByGuest:
              typeof data.guestOwnGoalsByGuest === 'object' && data.guestOwnGoalsByGuest !== null
                ? data.guestOwnGoalsByGuest
                : {},
            savesByUser:
              typeof data.savesByUser === 'object' && data.savesByUser !== null
                ? data.savesByUser
                : {},
            penaltySavesByUser:
              typeof data.penaltySavesByUser === 'object' && data.penaltySavesByUser !== null
                ? data.penaltySavesByUser
                : {},
            teamAssignments:
              typeof data.teamAssignments === 'object' && data.teamAssignments !== null
                ? data.teamAssignments
                : {},
            resultEntered: data.resultEntered === true,
            goalDeclarationPlayerIds: stringArray(data.goalDeclarationPlayerIds),
            score:
              typeof data.score === 'object' && data.score !== null ? data.score : {},
            finalMatchVotes:
              typeof data.finalMatchVotes === 'object' && data.finalMatchVotes !== null
                ? data.finalMatchVotes
                : {},
            votedPlayerIds: Array.isArray(data.votedPlayerIds)
              ? stringArray(data.votedPlayerIds)
              : [],
            completeVoterIds: Array.isArray(data.completeVoterIds)
              ? stringArray(data.completeVoterIds)
              : [],
            votingAutoClosed: data.votingAutoClosed === true,
          };
          if (JSON.stringify(nextValues) === JSON.stringify(currentValues)) return;
          const expiredVoting =
            data.status === 'voting' &&
            (timestampMs(data.votingDeadlineAt) ?? Infinity) <= Date.now();
          transaction.update(ref, {
            ...nextValues,
            ...(expiredVoting
              ? { status: 'completed', votingAutoClosed: true }
              : {}),
            resultEnteredAt:
              data.resultEnteredAt ?? Timestamp.fromMillis(Date.now()),
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminReopenVoting(matchId, votingDurationHours) {
        const actor = await currentActor();
        if (!canManageVoting(actor.email)) {
          throw new Error('Solo l’admin Domenico può riaprire le pagelle.');
        }
        const deadlineMs = votingDeadlineFromHours(Date.now(), votingDurationHours);
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          const expiredVoting =
            data.status === 'voting' &&
            (timestampMs(data.votingDeadlineAt) ?? Infinity) <= Date.now();
          if (data.status !== 'completed' && !expiredVoting) {
            throw new Error('Solo pagelle concluse si possono riaprire.');
          }
          const reopenCheck = resultCheckFromData(data);
          if (
            Object.keys(teamRecord(data.teamAssignments)).length > 0 &&
            !reopenCheck.readyToOpenVoting
          ) {
            throw new Error(
              `Pagelle non riapribili: ${reopenCheck.blockers.join(' ')} Correggi prima gol/risultato.`,
            );
          }
          const playedPlayerIds = getPlayedPlayerIds({
            attendance: mapAttendance(data.attendance),
            playedPlayerIds: Array.isArray(data.playedPlayerIds)
              ? stringArray(data.playedPlayerIds)
              : undefined,
            selectedPlayerIds: Array.isArray(data.selectedPlayerIds)
              ? stringArray(data.selectedPlayerIds)
              : undefined,
          });
          const votesRef = collection(db, 'matches', matchId, 'votes');
          const voteSnapshots = await Promise.all(
            playedPlayerIds.flatMap((voterUid) =>
              playedPlayerIds
                .filter((targetUid) => targetUid !== voterUid)
                .map((targetUid) => transaction.get(doc(votesRef, `${voterUid}_${targetUid}`))),
            ),
          );
          const votes = voteSnapshots.flatMap((voteSnapshot) => {
            if (!voteSnapshot.exists()) return [];
            const voteData = voteSnapshot.data();
            return [{
              voterUid: stringValue(voteData.voterUid),
              targetUid: stringValue(voteData.targetUid),
              vote: numberValue(voteData.vote),
            }];
          });
          transaction.update(ref, {
            status: 'voting',
            finalMatchVotes: {},
            votedPlayerIds: submittedVoterIds(playedPlayerIds, votes),
            completeVoterIds: completeVoterIdsFromVotes(playedPlayerIds, votes),
            votingAutoClosed: false,
            votingDeadlineAt: Timestamp.fromMillis(deadlineMs),
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminResetVotes(matchId, votingDurationHours) {
        const actor = await currentActor();
        if (!canManageVoting(actor.email)) {
          throw new Error('Solo l’admin Domenico può azzerare i voti.');
        }
        const deadlineMs = votingDeadlineFromHours(Date.now(), votingDurationHours);
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        const snapshot = await getDoc(ref);
        if (!snapshot.exists()) throw new Error('Partita non trovata.');
        if (snapshot.data().status === 'scheduled') {
          throw new Error('Le pagelle non sono ancora state aperte.');
        }
        const resetCheck = resultCheckFromData(snapshot.data());
        if (
          Object.keys(teamRecord(snapshot.data().teamAssignments)).length > 0 &&
          !resetCheck.readyToOpenVoting
        ) {
          throw new Error(
            `Pagelle non riapribili: ${resetCheck.blockers.join(' ')} Correggi prima gol/risultato.`,
          );
        }
        const [votesSnapshot, awardVotesSnapshot] = await Promise.all([
          getDocs(collection(db, 'matches', matchId, 'votes')),
          getDocs(collection(db, 'matches', matchId, 'awardVotes')),
        ]);
        const batch = writeBatch(db);
        votesSnapshot.docs.forEach((voteDoc) => batch.delete(voteDoc.ref));
        awardVotesSnapshot.docs.forEach((voteDoc) => batch.delete(voteDoc.ref));
        batch.update(ref, {
          status: 'voting',
          finalMatchVotes: {},
          votedPlayerIds: [],
          completeVoterIds: [],
          votingAutoClosed: false,
          votingDeadlineAt: Timestamp.fromMillis(deadlineMs),
          notificationVersion: nextNotificationVersion(snapshot.data()),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      },
    },

    polls: {
      observeGroupPolls(groupId, onChange, onError) {
        const pollsQuery = query(
          collection(getFirebaseDb(), 'polls'),
          where('groupId', '==', groupId),
        );
        return onSnapshot(
          pollsQuery,
          (snapshot) =>
            onChange(
              snapshot.docs
                .map(mapPoll)
                .filter((poll) => poll.kind === 'carpool' || poll.options.length >= 2)
                .sort(
                  (a, b) =>
                    (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0) ||
                    b.id.localeCompare(a.id),
                ),
            ),
          (error) => onError(asError(error)),
        );
      },

      async createPoll(groupId, poll) {
        const actor = await currentActor();
        if (actor.uid !== poll.createdBy) {
          throw new Error('Puoi creare un sondaggio solo a tuo nome.');
        }
        const kind = poll.kind ?? 'schedule';
        const linkedMatchId = poll.linkedMatchId?.trim() || undefined;
        if (kind !== 'schedule' && !linkedMatchId) {
          throw new Error(
            'Doccia e auto si riferiscono alla prossima partita: crea prima la partita.',
          );
        }
        if (kind === 'schedule' && linkedMatchId) {
          throw new Error(
            'Il sondaggio giorno/orario è separato: serve solo finché non c’è una prossima partita.',
          );
        }
        {
          const dbCheck = getFirebaseDb();
          const matchesSnapshot = await getDocs(
            query(collection(dbCheck, 'matches'), where('groupId', '==', groupId)),
          );
          const allMatches = matchesSnapshot.docs.map(mapMatch);
          const upcoming = getNearestMatch(allMatches);
          if (kind === 'schedule' && upcoming) {
            throw new Error(
              'La prossima partita è già fissata: usa doccia/auto, il sondaggio giorno/orario è chiuso.',
            );
          }
          if (kind !== 'schedule') {
            const linked = allMatches.find((match) => match.id === linkedMatchId);
            if (!linked || getMatchStartTime(linked) <= Date.now()) {
              throw new Error('Doccia e auto scadono al calcio d’inizio: partita già iniziata o non trovata.');
            }
          }
        }
        const validated =
          kind === 'carpool'
            ? validateCarpoolPollInput(poll.question)
            : kind === 'yesNo'
              ? validateYesNoPollInput(poll.question)
              : validatePollInput(poll.question, poll.options);
        if (!validated.ok) throw new Error(validated.error);
        const db = getFirebaseDb();
        const pollId = deterministicPollId(kind, linkedMatchId);
        const ref = doc(db, 'polls', pollId);

        // Duplicati legacy aperti (id casuale): blocca la nuova creazione,
        // la UI mostra il sondaggio principale e l'admin elimina i doppioni.
        const existingSnapshot = await getDocs(
          query(collection(db, 'polls'), where('groupId', '==', groupId)),
        );
        const existing = existingSnapshot.docs.map(mapPoll);
        const openDuplicate = existing.find(
          (item) =>
            item.id !== pollId &&
            item.status === 'open' &&
            (kind === 'schedule'
              ? pollKindOf(item) === 'schedule'
              : isSamePollSlot(item, kind, linkedMatchId)),
        );
        if (openDuplicate) {
          throw new Error(
            'Esiste già un sondaggio di questo tipo per la prossima partita: usa quello in Home o elimina i duplicati.',
          );
        }

        const payload = {
          ...buildPollDocumentData({
            groupId,
            question: validated.value.question,
            createdBy: poll.createdBy,
            createdByName: poll.createdByName,
            kind,
            linkedMatchId,
            options: validated.value.options,
          }),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        const current = existing.find((item) => item.id === pollId);
        if (current?.status === 'open') {
          throw new Error(
            'Questo sondaggio esiste già per la prossima partita: lo trovi in Home.',
          );
        }
        if (current?.status === 'closed') {
          // Ricreazione dopo chiusura: azzera sotto-collezioni ed eventi
          // push del ciclo precedente, poi riapre lo stesso documento.
          const [drivers, requests, events] = await Promise.all([
            getDocs(collection(db, 'polls', pollId, 'carDrivers')),
            getDocs(collection(db, 'polls', pollId, 'rideRequests')),
            getDocs(
              query(collection(db, 'notificationEvents'), where('pollId', '==', pollId)),
            ),
          ]);
          const cleanup = writeBatch(db);
          drivers.docs.forEach((item) => cleanup.delete(item.ref));
          requests.docs.forEach((item) => cleanup.delete(item.ref));
          events.docs.forEach((item) => cleanup.delete(item.ref));
          await cleanup.commit();
        }

        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (snapshot.exists() && snapshot.data().status === 'open') {
            throw new Error(
              'Questo sondaggio esiste già per la prossima partita: lo trovi in Home.',
            );
          }
          // set su documento chiuso = ricreazione; su inesistente = create.
          // Le regole distinguono i due casi e impongono l'id deterministico.
          transaction.set(ref, payload);
        });
        return pollId;
      },

      async votePoll(pollId, uid, optionId) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi votare solo a tuo nome.');
        await assertPollNotExpired(pollId);
        const db = getFirebaseDb();
        const ref = doc(db, 'polls', pollId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Sondaggio non trovato.');
          const poll = mapPoll(snapshot as QueryDocumentSnapshot<DocumentData>);
          if (poll.status !== 'open') throw new Error('Questo sondaggio è chiuso.');
          if (!poll.options.some((option) => option.id === optionId)) {
            throw new Error('Opzione del sondaggio non valida.');
          }
          transaction.update(ref, {
            votes: { ...poll.votes, [uid]: optionId },
            updatedAt: serverTimestamp(),
          });
        });
      },

      async closePoll(pollId) {
        const actor = await currentActor();
        const db = getFirebaseDb();
        const ref = doc(db, 'polls', pollId);
        return runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Sondaggio non trovato.');
          if (
            !isAdminEmail(actor.email) &&
            snapshot.data().createdBy !== actor.uid
          ) {
            throw new Error('Solo il creatore o l’admin possono chiudere un sondaggio.');
          }
          if (snapshot.data().status === 'closed') return false;
          transaction.update(ref, {
            status: 'closed',
            closedAt: serverTimestamp(),
            notificationVersion: nextNotificationVersion(snapshot.data()),
            updatedAt: serverTimestamp(),
          });
          return true;
        });
      },

      async deletePoll(pollId) {
        const actor = await currentActor();
        const db = getFirebaseDb();
        const pollSnapshot = await getDoc(doc(db, 'polls', pollId));
        if (!pollSnapshot.exists()) throw new Error('Sondaggio non trovato.');
        if (
          !isAdminEmail(actor.email) &&
          pollSnapshot.data().createdBy !== actor.uid
        ) {
          throw new Error('Solo il creatore o l’admin possono eliminare un sondaggio.');
        }
        const [drivers, requests, events] = await Promise.all([
          getDocs(collection(db, 'polls', pollId, 'carDrivers')),
          getDocs(collection(db, 'polls', pollId, 'rideRequests')),
          getDocs(
            query(collection(db, 'notificationEvents'), where('pollId', '==', pollId)),
          ),
        ]);
        const batch = writeBatch(db);
        drivers.docs.forEach((driverDoc) => batch.delete(driverDoc.ref));
        requests.docs.forEach((requestDoc) => batch.delete(requestDoc.ref));
        events.docs.forEach((eventDoc) => batch.delete(eventDoc.ref));
        batch.delete(doc(db, 'polls', pollId));
        await batch.commit();
      },

      observeCarpool(pollId, onChange, onError) {
        const db = getFirebaseDb();
        let drivers: CarDriver[] = [];
        let requests: RideRequest[] = [];
        let driversLoaded = false;
        let requestsLoaded = false;
        const emit = () => {
          if (driversLoaded && requestsLoaded) onChange({ drivers, requests });
        };
        const unsubscribeDrivers = onSnapshot(
          collection(db, 'polls', pollId, 'carDrivers'),
          (snapshot) => {
            drivers = snapshot.docs
              .map(mapCarDriver)
              .filter((driver): driver is CarDriver => Boolean(driver))
              .sort((a, b) => a.uid.localeCompare(b.uid));
            driversLoaded = true;
            emit();
          },
          (error) => onError(asError(error)),
        );
        const unsubscribeRequests = onSnapshot(
          collection(db, 'polls', pollId, 'rideRequests'),
          (snapshot) => {
            requests = snapshot.docs
              .map(mapRideRequest)
              .filter((request): request is RideRequest => Boolean(request))
              .sort((a, b) => a.passengerUid.localeCompare(b.passengerUid));
            requestsLoaded = true;
            emit();
          },
          (error) => onError(asError(error)),
        );
        return () => {
          unsubscribeDrivers();
          unsubscribeRequests();
        };
      },

      async setCarDriver(pollId, uid, available) {
        const actor = await currentActor();
        if (actor.uid !== uid && !isAdminEmail(actor.email)) {
          throw new Error('Puoi gestire solo la tua disponibilità auto.');
        }
        if (available) {
          await assertNoTestAccountUids([uid], 'segnalare FlegreaTester come autista');
        }
        if (available) await assertPollNotExpired(pollId);
        const db = getFirebaseDb();
        const pollRef = doc(db, 'polls', pollId);
        const driverRef = doc(db, 'polls', pollId, 'carDrivers', uid);
        const requestSnapshot = await getDocs(collection(db, 'polls', pollId, 'rideRequests'));
        const ownRequestRefs = requestSnapshot.docs
          .filter((requestDoc) => {
            const request = mapRideRequest(requestDoc);
            return Boolean(
              request &&
                (request.driverUid === uid || request.responses?.[uid]),
            );
          })
          .map((requestDoc) => requestDoc.ref);
        await runTransaction(db, async (transaction) => {
          const pollSnapshot = await transaction.get(pollRef);
          if (!pollSnapshot.exists()) throw new Error('Sondaggio auto non trovato.');
          const poll = mapPoll(pollSnapshot as QueryDocumentSnapshot<DocumentData>);
          if (poll.kind !== 'carpool') throw new Error('Questo non è un sondaggio auto.');
          if (poll.status !== 'open' && !isAdminEmail(actor.email)) {
            throw new Error('Questo sondaggio auto è chiuso.');
          }
          const driverSnapshot = await transaction.get(driverRef);
          const requestSnapshots = await Promise.all(
            ownRequestRefs.map((ref) => transaction.get(ref)),
          );
          if (!available) {
            requestSnapshots.forEach((snapshot) => {
              if (!snapshot.exists()) return;
              const request = mapRideRequest(
                snapshot as QueryDocumentSnapshot<DocumentData>,
              );
              if (!request) return;
              if (request.mode === 'broadcast') {
                // Ritira l'offerta; se era l'autista scelto, la broadcast
                // si riapre per gli altri.
                const responses = { ...(request.responses ?? {}) };
                delete responses[uid];
                transaction.update(snapshot.ref, {
                  driverUid: request.driverUid === uid ? '' : request.driverUid,
                  status:
                    request.driverUid === uid ? 'pending' : request.status,
                  responses,
                  version: request.version + 1,
                  updatedAt: serverTimestamp(),
                });
              } else if (request.driverUid === uid) {
                transaction.delete(snapshot.ref);
              }
            });
            if (driverSnapshot.exists()) transaction.delete(driverRef);
            return;
          }
          transaction.set(driverRef, {
            uid,
            createdAt: driverSnapshot.exists()
              ? driverSnapshot.data().createdAt
              : serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async requestRide(pollId, passengerUid, driverUid) {
        const actor = await currentActor();
        await assertPollNotExpired(pollId);
        if (actor.uid !== passengerUid && !isAdminEmail(actor.email)) {
          throw new Error('Puoi richiedere un passaggio solo a tuo nome.');
        }
        await assertNoTestAccountUids(
          [passengerUid, driverUid],
          'coinvolgere FlegreaTester nei passaggi',
        );
        const db = getFirebaseDb();
        const pollRef = doc(db, 'polls', pollId);
        const driverRef = doc(db, 'polls', pollId, 'carDrivers', driverUid);
        const requestRef = doc(db, 'polls', pollId, 'rideRequests', passengerUid);
        const allRequestSnapshot = await getDocs(
          collection(db, 'polls', pollId, 'rideRequests'),
        );
        const allRequestRefs = allRequestSnapshot.docs.map((requestDoc) => requestDoc.ref);
        if (!allRequestRefs.some((ref) => ref.id === passengerUid)) {
          allRequestRefs.push(requestRef);
        }
        return runTransaction(db, async (transaction) => {
          const pollSnapshot = await transaction.get(pollRef);
          if (!pollSnapshot.exists()) throw new Error('Sondaggio auto non trovato.');
          const poll = mapPoll(pollSnapshot as QueryDocumentSnapshot<DocumentData>);
          if (poll.kind !== 'carpool') throw new Error('Questo non è un sondaggio auto.');
          if (poll.status !== 'open') throw new Error('Questo sondaggio auto è chiuso.');
          const driverSnapshot = await transaction.get(driverRef);
          const requestSnapshots = await Promise.all(
            allRequestRefs.map((ref) => transaction.get(ref)),
          );
          const driver = driverSnapshot.exists()
            ? mapCarDriver(driverSnapshot as QueryDocumentSnapshot<DocumentData>)
            : null;
          const requests = requestSnapshots
            .filter((snapshot) => snapshot.exists())
            .map((snapshot) => mapRideRequest(snapshot as QueryDocumentSnapshot<DocumentData>))
            .filter((request): request is RideRequest => Boolean(request));
          const check = canRequestRide({
            passengerUid,
            driverUid,
            drivers: driver ? [driver] : [],
            requests,
          });
          if (!check.ok) throw new Error(check.error);
          const existing = requests.find((request) => request.passengerUid === passengerUid);
          const existingSnapshot = requestSnapshots.find(
            (snapshot) => snapshot.id === passengerUid && snapshot.exists(),
          );
          const version = (existing?.version ?? 0) + 1;
          transaction.set(requestRef, {
            passengerUid,
            driverUid,
            status: 'pending',
            mode: 'direct',
            responses: {},
            version,
            createdAt: existingSnapshot?.data()?.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return { changed: true, version, driverUid, status: 'pending' as const, mode: 'direct' as const };
        });
      },

      async cancelRideRequest(pollId, passengerUid) {
        const actor = await currentActor();
        if (actor.uid !== passengerUid && !isAdminEmail(actor.email)) {
          throw new Error('Puoi annullare solo la tua richiesta di passaggio.');
        }
        const db = getFirebaseDb();
        const pollRef = doc(db, 'polls', pollId);
        const requestRef = doc(db, 'polls', pollId, 'rideRequests', passengerUid);
        await runTransaction(db, async (transaction) => {
          const pollSnapshot = await transaction.get(pollRef);
          if (!pollSnapshot.exists()) throw new Error('Sondaggio auto non trovato.');
          const poll = mapPoll(pollSnapshot as QueryDocumentSnapshot<DocumentData>);
          if (poll.kind !== 'carpool') throw new Error('Questo non è un sondaggio auto.');
          if (poll.status !== 'open' && !isAdminEmail(actor.email)) {
            throw new Error('Questo sondaggio auto è chiuso.');
          }
          const requestSnapshot = await transaction.get(requestRef);
          if (requestSnapshot.exists()) transaction.delete(requestRef);
        });
      },

      async respondRideRequest(pollId, passengerUid, accepted) {
        const actor = await currentActor();
        await assertNoTestAccountUids([passengerUid], 'rispondere a FlegreaTester nei passaggi');
        await assertPollNotExpired(pollId);
        const db = getFirebaseDb();
        const pollRef = doc(db, 'polls', pollId);
        const requestRef = doc(db, 'polls', pollId, 'rideRequests', passengerUid);
        return runTransaction(db, async (transaction) => {
          const pollSnapshot = await transaction.get(pollRef);
          if (!pollSnapshot.exists()) throw new Error('Sondaggio auto non trovato.');
          const poll = mapPoll(pollSnapshot as QueryDocumentSnapshot<DocumentData>);
          if (poll.kind !== 'carpool') throw new Error('Questo non è un sondaggio auto.');
          if (poll.status !== 'open' && !isAdminEmail(actor.email)) {
            throw new Error('Questo sondaggio auto è chiuso.');
          }
          const requestSnapshot = await transaction.get(requestRef);
          if (!requestSnapshot.exists()) throw new Error('Richiesta di passaggio non trovata.');
          const request = mapRideRequest(
            requestSnapshot as QueryDocumentSnapshot<DocumentData>,
          );
          if (!request) throw new Error('Richiesta di passaggio non valida.');
          if (request.mode === 'broadcast') {
            throw new Error('Questa è una richiesta a tutti: rispondi dalla card broadcast.');
          }
          if (actor.uid !== request.driverUid && !isAdminEmail(actor.email)) {
            throw new Error('Solo l’autista può accettare o rifiutare questa richiesta.');
          }
          const nextStatus = accepted ? 'accepted' : 'rejected';
          if (request.status === nextStatus) {
            return {
              changed: false,
              version: request.version,
              driverUid: request.driverUid,
              status: nextStatus,
              mode: 'direct' as const,
              responderUid: request.driverUid,
            };
          }
          const version = request.version + 1;
          transaction.update(requestRef, {
            status: nextStatus,
            version,
            updatedAt: serverTimestamp(),
          });
          return {
            changed: true,
            version,
            driverUid: request.driverUid,
            status: nextStatus,
            mode: 'direct' as const,
            responderUid: request.driverUid,
          };
        });
      },
      async requestRideBroadcast(pollId, passengerUid) {
        const actor = await currentActor();
        await assertPollNotExpired(pollId);
        if (actor.uid !== passengerUid && !isAdminEmail(actor.email)) {
          throw new Error('Puoi richiedere un passaggio solo a tuo nome.');
        }
        await assertNoTestAccountUids(
          [passengerUid],
          'coinvolgere FlegreaTester nei passaggi',
        );
        const db = getFirebaseDb();
        const pollRef = doc(db, 'polls', pollId);
        const requestRef = doc(db, 'polls', pollId, 'rideRequests', passengerUid);
        return runTransaction(db, async (transaction) => {
          const pollSnapshot = await transaction.get(pollRef);
          if (!pollSnapshot.exists()) throw new Error('Sondaggio auto non trovato.');
          const poll = mapPoll(pollSnapshot as QueryDocumentSnapshot<DocumentData>);
          if (poll.kind !== 'carpool') throw new Error('Questo non è un sondaggio auto.');
          if (poll.status !== 'open') throw new Error('Questo sondaggio auto è chiuso.');
          if (!poll.linkedMatchId) {
            throw new Error('La richiesta a tutti vale solo per la prossima partita.');
          }
          const requestSnapshot = await transaction.get(requestRef);
          const existing = requestSnapshot.exists()
            ? mapRideRequest(requestSnapshot as QueryDocumentSnapshot<DocumentData>)
            : null;
          if (existing?.mode === 'broadcast' && existing.status === 'pending') {
            return {
              changed: false,
              version: existing.version,
              driverUid: '',
              status: 'pending' as const,
              mode: 'broadcast' as const,
            };
          }
          const version = (existing?.version ?? 0) + 1;
          transaction.set(requestRef, {
            passengerUid,
            driverUid: '',
            status: 'pending',
            mode: 'broadcast',
            responses: {},
            version,
            createdAt: requestSnapshot.exists()
              ? requestSnapshot.data().createdAt
              : serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return {
            changed: true,
            version,
            driverUid: '',
            status: 'pending' as const,
            mode: 'broadcast' as const,
          };
        });
      },

      async respondRideBroadcast(pollId, passengerUid, accepted) {
        const actor = await currentActor();
        await assertNoTestAccountUids([passengerUid], 'rispondere a FlegreaTester nei passaggi');
        await assertPollNotExpired(pollId);
        if (actor.uid === passengerUid) {
          throw new Error('Non puoi rispondere alla tua richiesta di passaggio.');
        }
        const db = getFirebaseDb();
        const pollRef = doc(db, 'polls', pollId);
        const requestRef = doc(db, 'polls', pollId, 'rideRequests', passengerUid);
        const driverRef = doc(db, 'polls', pollId, 'carDrivers', actor.uid);
        return runTransaction(db, async (transaction) => {
          const pollSnapshot = await transaction.get(pollRef);
          if (!pollSnapshot.exists()) throw new Error('Sondaggio auto non trovato.');
          const poll = mapPoll(pollSnapshot as QueryDocumentSnapshot<DocumentData>);
          if (poll.kind !== 'carpool') throw new Error('Questo non è un sondaggio auto.');
          if (poll.status !== 'open') throw new Error('Questo sondaggio auto è chiuso.');
          const requestSnapshot = await transaction.get(requestRef);
          if (!requestSnapshot.exists()) throw new Error('Richiesta di passaggio non trovata.');
          const request = mapRideRequest(
            requestSnapshot as QueryDocumentSnapshot<DocumentData>,
          );
          if (!request || !canRespondToBroadcast(request, actor.uid)) {
            throw new Error('Questa richiesta a tutti non è più aperta.');
          }
          const response = accepted ? 'accepted' : 'rejected';
          if (request.responses?.[actor.uid] === response) {
            return {
              changed: false,
              version: request.version,
              driverUid: '',
              status: request.status,
              mode: 'broadcast' as const,
              responderUid: actor.uid,
            };
          }
          const driverSnapshot = accepted
            ? await transaction.get(driverRef)
            : null;
          const version = request.version + 1;
          transaction.update(requestRef, {
            responses: { ...(request.responses ?? {}), [actor.uid]: response },
            version,
            updatedAt: serverTimestamp(),
          });
          if (accepted) {
            // Chi si offre prende la macchina: compare anche tra gli autisti.
            transaction.set(driverRef, {
              uid: actor.uid,
              createdAt: driverSnapshot?.exists()
                ? driverSnapshot.data().createdAt
                : serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          return {
            changed: true,
            version,
            driverUid: '',
            status: request.status,
            mode: 'broadcast' as const,
            responderUid: actor.uid,
          };
        });
      },

      async chooseBroadcastDriver(pollId, passengerUid, driverUid) {
        const actor = await currentActor();
        await assertPollNotExpired(pollId);
        if (actor.uid !== passengerUid && !isAdminEmail(actor.email)) {
          throw new Error('Solo il passeggero può scegliere chi gli dà il passaggio.');
        }
        await assertNoTestAccountUids(
          [passengerUid, driverUid],
          'coinvolgere FlegreaTester nei passaggi',
        );
        const db = getFirebaseDb();
        const pollRef = doc(db, 'polls', pollId);
        const requestRef = doc(db, 'polls', pollId, 'rideRequests', passengerUid);
        return runTransaction(db, async (transaction) => {
          const pollSnapshot = await transaction.get(pollRef);
          if (!pollSnapshot.exists()) throw new Error('Sondaggio auto non trovato.');
          const poll = mapPoll(pollSnapshot as QueryDocumentSnapshot<DocumentData>);
          if (poll.kind !== 'carpool') throw new Error('Questo non è un sondaggio auto.');
          if (poll.status !== 'open') throw new Error('Questo sondaggio auto è chiuso.');
          const requestSnapshot = await transaction.get(requestRef);
          if (!requestSnapshot.exists()) throw new Error('Richiesta di passaggio non trovata.');
          const request = mapRideRequest(
            requestSnapshot as QueryDocumentSnapshot<DocumentData>,
          );
          if (!request || !canChooseBroadcastDriver(request, driverUid)) {
            throw new Error('Questo giocatore non si è offerto di darti un passaggio.');
          }
          const version = request.version + 1;
          transaction.update(requestRef, {
            driverUid,
            status: 'accepted',
            version,
            updatedAt: serverTimestamp(),
          });
          return {
            changed: true,
            version,
            driverUid,
            status: 'accepted' as const,
            mode: 'broadcast' as const,
            responderUid: driverUid,
          };
        });
      },
    },

    cardRatings: {
      observeGroupCardRatings(groupId, onChange, onError) {
        const ratingsQuery = query(collection(getFirebaseDb(), 'cardRatings'), where('groupId', '==', groupId));
        // Listener incrementale: rimappa solo i documenti cambiati e
        // conserva l'identità degli altri, così media/classifiche non
        // ricalcolano tutto a ogni snapshot. Le scritture locali in
        // attesa sono incluse (latency compensation Firestore).
        const byId = new Map<string, CardRating>();
        let firstSnapshot = true;
        return onSnapshot(ratingsQuery, (snapshot) => {
          let changed = firstSnapshot;
          firstSnapshot = false;
          for (const change of snapshot.docChanges()) {
            if (change.type === 'removed') {
              changed = byId.delete(change.doc.id) || changed;
              continue;
            }
            const rating = mapCardRating(change.doc);
            if (!rating) {
              changed = byId.delete(change.doc.id) || changed;
              continue;
            }
            byId.set(change.doc.id, rating);
            changed = true;
          }
          if (changed) {
            onChange([...byId.values()].sort((a, b) => a.id.localeCompare(b.id)));
          }
        }, (error) => onError(asError(error)));
      },
      async saveCardRating(input) {
        const actor = await currentActor();
        if (actor.uid !== input.voterUid) throw new Error('Puoi salvare solo la tua valutazione.');
        if (!canRateCard(input.voterUid, input.targetUid)) throw new Error('Non puoi valutare te stesso.');
        const validated = validateCardRatingValues(input.kind, input.values);
        if (!validated.ok) throw new Error(validated.error);
        const validatedStars = validateCardStars(input.stars);
        if (!validatedStars.ok) throw new Error(validatedStars.error);
        // Niente getDoc preliminari: profili già in listener e regole
        // Firestore verificano comunque votante/target attivi, gruppo
        // e coerenza ruolo. Una sola scrittura = aggiornamento rapido.
        const ref = doc(getFirebaseDb(), 'cardRatings', cardRatingId(input.voterUid, input.targetUid));
        try {
          await setDoc(ref, {
            groupId: input.groupId,
            voterUid: input.voterUid,
            targetUid: input.targetUid,
            kind: input.kind,
            values: validated.values,
            skillStars: validatedStars.stars.skillStars,
            weakFootStars: validatedStars.stars.weakFootStars,
            ...(input.isExisting ? {} : { createdAt: serverTimestamp() }),
            updatedAt: serverTimestamp(),
          }, { merge: true });
        } catch (error) {
          if ((error as { code?: string })?.code === 'permission-denied') {
            throw new Error('Valutazione non salvata: compagno non attivo o parametri non coerenti con il suo ruolo.');
          }
          throw error;
        }
      },
      async deleteOwnCardRating(voterUid, targetUid) {
        const actor = await currentActor();
        if (actor.uid !== voterUid) throw new Error('Puoi eliminare solo la tua valutazione.');
        await deleteDoc(doc(getFirebaseDb(), 'cardRatings', cardRatingId(voterUid, targetUid)));
      },
      async adminResetCardRatings(filter) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) throw new Error('Solo l’admin può azzerare le valutazioni carta.');
        if (!filter.targetUid && !filter.voterUid) throw new Error('Scegli un compagno da azzerare.');
        const db = getFirebaseDb();
        const field = filter.targetUid ? 'targetUid' : 'voterUid';
        const value = filter.targetUid ?? filter.voterUid as string;
        const snapshot = await getDocs(query(collection(db, 'cardRatings'), where(field, '==', value)));
        const batch = writeBatch(db);
        snapshot.docs.forEach((item) => batch.delete(item.ref));
        await batch.commit();
        return snapshot.size;
      },
    },

    simulations: {
      observeGroupSimulationResults(groupId, onChange, onError) {
        const resultsQuery = query(
          collection(getFirebaseDb(), 'simulationResults'),
          where('groupId', '==', groupId),
        );
        return onSnapshot(
          resultsQuery,
          (snapshot) =>
            onChange(
              snapshot.docs
                .flatMap((item) => {
                  const result = mapSimulationResult(item);
                  return result ? [result] : [];
                })
                .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)),
            ),
          (error) => onError(asError(error)),
        );
      },
      async saveSimulationResult(rawInput) {
        const actor = await currentActor();
        const validated = validateStoredSimulationResultPayload(rawInput);
        if (!validated.ok) throw new Error(validated.error);
        const input = validated.value;
        if (input.mode !== 'solo') {
          throw new Error('Le sfide online si registrano dalla stanza.');
        }
        if (actor.uid !== input.creatorUid) {
          throw new Error('Puoi salvare solo le tue simulazioni.');
        }
        const db = getFirebaseDb();
        const profileIds = [...new Set([actor.uid, ...input.playerIds])];
        const profileSnapshots = await Promise.all(
          profileIds.map((uid) => getDoc(doc(db, 'users', uid))),
        );
        const profiles = profileSnapshots.map((snapshot, index) =>
          snapshot.exists() ? mapProfile(profileIds[index], snapshot.data()) : null,
        );
        if (
          profiles.some(
            (profile) =>
              !profile || !isPlayableMember(profile) || profile.groupId !== input.groupId,
          )
        ) {
          throw new Error('Simulazione con membri non attivi: risultato non salvato.');
        }
        const ref = doc(
          db,
          'simulationResults',
          simulationResultDocumentId(input.creatorUid, input.runId),
        );
        return runTransaction(db, async (transaction) => {
          const existing = await transaction.get(ref);
          if (existing.exists()) return false;
          transaction.set(ref, {
            groupId: input.groupId,
            creatorUid: input.creatorUid,
            runId: input.runId,
            mode: input.mode,
            roomId: input.roomId,
            hostUid: input.hostUid,
            guestUid: input.guestUid,
            winnerUid: input.winnerUid,
            round: input.round,
            seed: input.seed,
            scoreBianchi: input.scoreBianchi,
            scoreNeri: input.scoreNeri,
            bianchiPlayerIds: input.bianchiPlayerIds,
            neriPlayerIds: input.neriPlayerIds,
            playerIds: input.playerIds,
            slotsByPlayer: input.slotsByPlayer,
            goalsByPlayer: input.goalsByPlayer,
            ownGoalsByPlayer: input.ownGoalsByPlayer,
            savesByPlayer: input.savesByPlayer,
            spectacularSavesByPlayer: input.spectacularSavesByPlayer,
            votesByPlayer: input.votesByPlayer,
            fantavotiByPlayer: input.fantavotiByPlayer,
            injuredPlayerIds: input.injuredPlayerIds,
            interactiveDecisions: input.interactiveDecisions ?? [],
            mvpPlayerId: input.mvpPlayerId,
            draftBianchiOverall: input.draftBianchiOverall,
            draftBianchiChemistry: input.draftBianchiChemistry,
            draftNeriOverall: input.draftNeriOverall,
            draftNeriChemistry: input.draftNeriChemistry,
            createdAt: serverTimestamp(),
          });
          return true;
        });
      },

      async resetSimulationStats(groupId) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) {
          throw new Error('Solo Domenico admin può resettare le statistiche simulatore.');
        }
        const db = getFirebaseDb();
        let deleted = 0;
        // Batch da 450: cancella solo simulationResults del gruppo.
        // Partite reali, pagelle, carte, stanze e tornei non vengono toccati.
        for (;;) {
          const snapshot = await getDocs(
            query(
              collection(db, 'simulationResults'),
              where('groupId', '==', groupId),
              limit(450),
            ),
          );
          if (snapshot.empty) break;
          const batch = writeBatch(db);
          snapshot.docs.forEach((item) => batch.delete(item.ref));
          await batch.commit();
          deleted += snapshot.size;
          if (snapshot.size < 450) break;
        }
        return deleted;
      },

      observeGroupSimulationRooms(groupId, onChange, onError) {
        const roomsQuery = query(
          collection(getFirebaseDb(), 'simulationRooms'),
          where('groupId', '==', groupId),
        );
        return onSnapshot(
          roomsQuery,
          (snapshot) =>
            onChange(
              snapshot.docs
                .flatMap((item) => {
                  const room = mapSimulationRoom(item);
                  return room ? [room] : [];
                })
                .sort((a, b) => (b.updatedAtMs ?? b.createdAtMs ?? 0) - (a.updatedAtMs ?? a.createdAtMs ?? 0)),
            ),
          (error) => onError(asError(error)),
        );
      },

      async createSimulationRoom(input) {
        const actor = await currentActor();
        if (actor.uid !== input.hostUid || input.groupId !== 'brotherhood') {
          throw new Error('Puoi creare una stanza solo a tuo nome.');
        }
        const poolPlayers = input.poolPlayers.map((player) => mapSimulatorPlayer(player));
        if (
          poolPlayers.some((player) => !player) ||
          poolPlayers.length !== 10 ||
          new Set(poolPlayers.map((player) => player?.id)).size !== 10
        ) {
          throw new Error('Servono 10 compagni diversi nel pool della stanza.');
        }
        await assertSimulationCardsComplete(actor.uid);
        const db = getFirebaseDb();
        const profileSnapshots = await Promise.all(
          poolPlayers.map((player) => getDoc(doc(db, 'users', player!.id))),
        );
        if (
          profileSnapshots.some((snapshot) => {
            if (!snapshot.exists()) return true;
            const profile = mapProfile(snapshot.id, snapshot.data());
            return !isPlayableMember(profile) || profile.groupId !== 'brotherhood';
          })
        ) {
          throw new Error('Pool con membri non attivi: stanza non creata.');
        }
        const roomId = newSimulationRoomId();
        const nowMs = Date.now();
        const room: SimulationRoom = {
          id: roomId,
          groupId: 'brotherhood',
          hostUid: actor.uid,
          guestUid: '',
          participantIds: [actor.uid],
          status: 'open',
          poolPlayerIds: poolPlayers.map((player) => player!.id),
          poolPlayers: poolPlayers as SimulatorPlayer[],
          hostReady: false,
          guestReady: false,
          turnUid: '',
          picks: [],
          seed: simulationRoomSeed(roomId, 1),
          runId: simulationRoomRunId(roomId, 1),
          round: 1,
          scoreBianchi: 0,
          scoreNeri: 0,
          winnerUid: '',
          resultId: '',
          abandonedBy: '',
          hostRematchReady: false,
          guestRematchReady: false,
          tournamentId: '',
          tournamentMatchId: '',
          expiresAtMs: nowMs + SIMULATION_ROOM_TTL_MS,
          hostLastSeenAtMs: nowMs,
        };
        const roomRef = doc(db, 'simulationRooms', roomId);
        const pointerRef = doc(db, 'simulationRoomMembers', actor.uid);
        await runTransaction(db, async (transaction) => {
          const pointer = await transaction.get(pointerRef);
          if (pointer.exists()) {
            const existingRoomId = stringValue(pointer.data().roomId);
            if (existingRoomId && existingRoomId !== roomId) {
              const existingSnap = await transaction.get(doc(db, 'simulationRooms', existingRoomId));
              const existing = existingSnap.exists()
                ? mapSimulationRoom({ id: existingSnap.id, data: () => existingSnap.data() })
                : null;
              if (existing && isActiveSimulationRoom(existing)) {
                const expired =
                  (existing.status === 'open' || existing.status === 'ready') &&
                  Boolean(existing.expiresAtMs && existing.expiresAtMs <= nowMs);
                if (!expired) {
                  throw new Error('Hai già una stanza o sfida attiva: rientra o chiudila prima.');
                }
                transaction.update(existingSnap.ref, {
                  status: 'expired',
                  turnUid: '',
                  updatedAt: serverTimestamp(),
                });
                if (existing.guestUid) {
                  transaction.delete(doc(db, 'simulationRoomMembers', existing.guestUid));
                }
              }
            }
          }
          transaction.set(roomRef, {
            ...simulationRoomData(room),
            createdAt: serverTimestamp(),
          });
          transaction.set(pointerRef, {
            uid: actor.uid,
            roomId,
            groupId: 'brotherhood',
            updatedAt: serverTimestamp(),
          });
        });
        return roomId;
      },

      async joinSimulationRoom(roomId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi entrare solo a tuo nome.');
        await assertSimulationCardsComplete(uid);
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const pointerRef = doc(db, 'simulationRoomMembers', uid);
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          const [roomSnap, pointerSnap] = await Promise.all([
            transaction.get(roomRef),
            transaction.get(pointerRef),
          ]);
          if (!roomSnap.exists()) throw new Error('Stanza non trovata.');
          const room = mapSimulationRoom({ id: roomSnap.id, data: () => roomSnap.data() });
          if (!room) throw new Error('Stanza non valida.');
          if (pointerSnap.exists()) {
            const existingRoomId = stringValue(pointerSnap.data().roomId);
            if (existingRoomId && existingRoomId !== roomId) {
              const existingSnap = await transaction.get(doc(db, 'simulationRooms', existingRoomId));
              const existing = existingSnap.exists()
                ? mapSimulationRoom({ id: existingSnap.id, data: () => existingSnap.data() })
                : null;
              if (existing && isActiveSimulationRoom(existing)) {
                throw new Error('Hai già una stanza o sfida attiva.');
              }
            }
          }
          if (room.hostUid === uid) throw new Error('Sei già il creatore di questa stanza.');
          if (room.status !== 'open' || room.guestUid) {
            throw new Error('Stanza già occupata o non più aperta.');
          }
          if (room.expiresAtMs && room.expiresAtMs <= nowMs) {
            throw new Error('Stanza scaduta: creane o scegline un’altra.');
          }
          const bothReady = room.hostReady;
          const next: SimulationRoom = {
            ...room,
            guestUid: uid,
            participantIds: [room.hostUid, uid],
            guestReady: bothReady,
            status: bothReady ? 'draft' : 'ready',
            turnUid: bothReady ? expectedTurnUid({ ...room, guestUid: uid }) : '',
            turnDeadlineAtMs: bothReady ? nowMs + SIMULATION_PICK_MS : undefined,
            expiresAtMs: nowMs + SIMULATION_ROOM_TTL_MS,
            guestLastSeenAtMs: nowMs,
          };
          transaction.update(roomRef, simulationRoomData(next));
          transaction.set(pointerRef, {
            uid,
            roomId,
            groupId: 'brotherhood',
            updatedAt: serverTimestamp(),
          });
        });
      },

      async setSimulationRoomReady(roomId, uid, ready) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi segnare pronto solo te stesso.');
        if (ready) await assertSimulationCardsComplete(uid);
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          const snap = await transaction.get(roomRef);
          if (!snap.exists()) throw new Error('Stanza non trovata.');
          const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
          if (!room || !simulationRoomSide(room, uid)) throw new Error('Non sei in questa stanza.');
          if (room.status !== 'open' && room.status !== 'ready') {
            throw new Error('La sfida è già partita.');
          }
          if (room.expiresAtMs && room.expiresAtMs <= nowMs) throw new Error('Stanza scaduta.');
          const next: SimulationRoom = {
            ...room,
            hostReady: uid === room.hostUid ? ready : room.hostReady,
            guestReady: uid === room.guestUid ? ready : room.guestReady,
            expiresAtMs: nowMs + SIMULATION_ROOM_TTL_MS,
            hostLastSeenAtMs: uid === room.hostUid ? nowMs : room.hostLastSeenAtMs,
            guestLastSeenAtMs: uid === room.guestUid ? nowMs : room.guestLastSeenAtMs,
          };
          if (next.guestUid && next.hostReady && next.guestReady) {
            next.status = 'draft';
            next.turnUid = expectedTurnUid(next);
            next.turnDeadlineAtMs = nowMs + SIMULATION_PICK_MS;
          } else {
            next.status = next.guestUid ? 'ready' : 'open';
            next.turnUid = '';
            next.turnDeadlineAtMs = undefined;
          }
          transaction.update(roomRef, simulationRoomData(next));
        });
      },

      async pickSimulationRoomPlayer(roomId, uid, playerId) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi scegliere solo nel tuo turno.');
        await assertNoTestAccountUids([playerId], 'scegliere FlegreaTester nel draft');
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          const snap = await transaction.get(roomRef);
          if (!snap.exists()) throw new Error('Stanza non trovata.');
          const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
          if (!room || room.status !== 'draft') throw new Error('Draft non attivo.');
          if (room.turnUid !== uid || expectedTurnUid(room) !== uid) {
            throw new Error('Non è il tuo turno.');
          }
          if (room.turnDeadlineAtMs && room.turnDeadlineAtMs <= nowMs) {
            throw new Error('Tempo scaduto: scatta la scelta automatica.');
          }
          const side = simulationRoomSide(room, uid);
          const slot = side ? nextSlotForSide(room.picks, side) : null;
          if (!side || !slot) throw new Error('Formazione già completa.');
          if (!room.poolPlayerIds.includes(playerId) || room.picks.some((pick) => pick.playerId === playerId)) {
            throw new Error('Giocatore non disponibile nel pool.');
          }
          const picks = [...room.picks, { uid, side, slot, playerId, auto: false }];
          const complete = picks.length === 10;
          const next: SimulationRoom = {
            ...room,
            picks,
            status: complete ? 'live' : 'draft',
            turnUid: complete ? '' : expectedTurnUid({ ...room, picks }),
            turnDeadlineAtMs: complete ? undefined : nowMs + SIMULATION_PICK_MS,
            startAtMs: complete ? nowMs + SIMULATION_ONLINE_START_DELAY_MS : room.startAtMs,
            expiresAtMs: nowMs + SIMULATION_ROOM_TTL_MS,
            hostLastSeenAtMs: uid === room.hostUid ? nowMs : room.hostLastSeenAtMs,
            guestLastSeenAtMs: uid === room.guestUid ? nowMs : room.guestLastSeenAtMs,
          };
          if (!validateSimulationRoomPicks(next)) throw new Error('Scelta draft non valida.');
          transaction.update(roomRef, simulationRoomData(next));
        });
      },

      async autoPickSimulationRoomPlayer(roomId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) return false;
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        return runTransaction(db, async (transaction) => {
          const snap = await transaction.get(roomRef);
          if (!snap.exists()) return false;
          const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
          if (!room || room.status !== 'draft' || !simulationRoomSide(room, uid)) return false;
          if (!room.turnDeadlineAtMs || room.turnDeadlineAtMs > nowMs) return false;
          const turnUid = expectedTurnUid(room);
          const side = simulationRoomSide(room, turnUid);
          const slot = side ? nextSlotForSide(room.picks, side) : null;
          const player = slot ? bestAutoPick(room.poolPlayers, room.picks, slot) : null;
          if (!side || !slot || !player) return false;
          const picks = [...room.picks, { uid: turnUid, side, slot, playerId: player.id, auto: true }];
          const complete = picks.length === 10;
          const next: SimulationRoom = {
            ...room,
            picks,
            status: complete ? 'live' : 'draft',
            turnUid: complete ? '' : expectedTurnUid({ ...room, picks }),
            turnDeadlineAtMs: complete ? undefined : nowMs + SIMULATION_PICK_MS,
            startAtMs: complete ? nowMs + SIMULATION_ONLINE_START_DELAY_MS : room.startAtMs,
            expiresAtMs: nowMs + SIMULATION_ROOM_TTL_MS,
          };
          if (!validateSimulationRoomPicks(next)) return false;
          transaction.update(roomRef, simulationRoomData(next));
          return true;
        });
      },

      async leaveSimulationRoom(roomId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi uscire solo a tuo nome.');
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          const snap = await transaction.get(roomRef);
          if (!snap.exists()) {
            transaction.delete(doc(db, 'simulationRoomMembers', uid));
            return;
          }
          const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
          if (!room || !simulationRoomSide(room, uid)) throw new Error('Non sei in questa stanza.');
          const hostPointer = doc(db, 'simulationRoomMembers', room.hostUid);
          const guestPointer = room.guestUid ? doc(db, 'simulationRoomMembers', room.guestUid) : null;
          const ownPointer = doc(db, 'simulationRoomMembers', uid);
          const ownPointerSnap = await transaction.get(ownPointer);
          if (room.status === 'finished') {
            // La stanza resta finished/rientrabile per riepilogo e
            // rivincita: uscire archivia solo la vista dell'utente.
            const next: SimulationRoom = {
              ...room,
              hostRematchReady: uid === room.hostUid ? false : room.hostRematchReady,
              guestRematchReady: uid === room.guestUid ? false : room.guestRematchReady,
              expiresAtMs: nowMs + 30 * 60 * 1000,
            };
            transaction.update(roomRef, simulationRoomData(next));
            if (ownPointerSnap.exists()) transaction.delete(ownPointer);
            return;
          }
          if (!isActiveSimulationRoom(room)) {
            if (ownPointerSnap.exists()) transaction.delete(ownPointer);
            return;
          }
          if (room.status === 'ready' && uid === room.guestUid && !room.tournamentId) {
            const next: SimulationRoom = {
              ...room,
              guestUid: '',
              participantIds: [room.hostUid],
              guestReady: false,
              status: 'open',
              turnUid: '',
              turnDeadlineAtMs: undefined,
              guestLastSeenAtMs: undefined,
              expiresAtMs: nowMs + SIMULATION_ROOM_TTL_MS,
            };
            transaction.update(roomRef, simulationRoomData(next));
            if (guestPointer) transaction.delete(guestPointer);
            return;
          }
          const abandoned =
            room.status === 'draft' ||
            room.status === 'live' ||
            (room.status === 'ready' && Boolean(room.tournamentId));
          const next: SimulationRoom = {
            ...room,
            status: abandoned ? 'abandoned' : 'cancelled',
            abandonedBy: abandoned ? uid : room.abandonedBy,
            winnerUid: abandoned ? (uid === room.hostUid ? room.guestUid : room.hostUid) : room.winnerUid,
            turnUid: '',
            turnDeadlineAtMs: undefined,
          };
          await syncTournamentFromRoomInTransaction(transaction, next);
          transaction.update(roomRef, simulationRoomData(next));
          transaction.delete(hostPointer);
          if (guestPointer) transaction.delete(guestPointer);
        });
      },

      async expireSimulationRoom(roomId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) return false;
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        return runTransaction(db, async (transaction) => {
          const snap = await transaction.get(roomRef);
          if (!snap.exists()) return false;
          const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
          if (
            !room ||
            (room.status !== 'open' && room.status !== 'ready') ||
            !room.expiresAtMs ||
            room.expiresAtMs > nowMs
          ) return false;
          transaction.update(roomRef, {
            status: 'expired',
            turnUid: '',
            turnDeadlineAt: null,
            updatedAt: serverTimestamp(),
          });
          transaction.delete(doc(db, 'simulationRoomMembers', room.hostUid));
          if (room.guestUid) transaction.delete(doc(db, 'simulationRoomMembers', room.guestUid));
          return true;
        });
      },

      async claimDisconnectedSimulationRoom(roomId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi chiudere solo la tua sfida.');
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          const snap = await transaction.get(roomRef);
          if (!snap.exists()) throw new Error('Stanza non trovata.');
          const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
          if (!room || (room.status !== 'draft' && room.status !== 'live') || !simulationRoomSide(room, uid)) {
            throw new Error('Sfida non attiva.');
          }
          const opponentUid = uid === room.hostUid ? room.guestUid : room.hostUid;
          const opponentLastSeen = opponentUid === room.hostUid ? room.hostLastSeenAtMs : room.guestLastSeenAtMs;
          if (!opponentLastSeen || nowMs - opponentLastSeen < SIMULATION_DISCONNECT_CLAIM_MS) {
            throw new Error('L’avversario risulta ancora online o è uscito da poco.');
          }
          const next: SimulationRoom = {
            ...room,
            status: 'abandoned',
            abandonedBy: opponentUid,
            winnerUid: uid,
            turnUid: '',
            turnDeadlineAtMs: undefined,
          };
          await syncTournamentFromRoomInTransaction(transaction, next);
          transaction.update(roomRef, simulationRoomData(next));
          transaction.delete(doc(db, 'simulationRoomMembers', room.hostUid));
          if (room.guestUid) transaction.delete(doc(db, 'simulationRoomMembers', room.guestUid));
        });
      },

      async heartbeatSimulationRoom(roomId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) return;
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const snap = await getDoc(roomRef);
        if (!snap.exists()) return;
        const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
        if (!room || !simulationRoomSide(room, uid) || !isActiveSimulationRoom(room)) return;
        await updateDoc(roomRef, {
          [uid === room.hostUid ? 'hostLastSeenAt' : 'guestLastSeenAt']: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      },

      async submitSimulationRoomDecision(roomId, uid, input) {
        const actor = await currentActor();
        if (actor.uid !== uid) return false;
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        return runTransaction(db, async (transaction) => {
          const snap = await transaction.get(roomRef);
          if (!snap.exists()) return false;
          const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
          if (
            !room ||
            room.status !== 'live' ||
            room.picks.length !== 10 ||
            !room.startAtMs ||
            !simulationRoomSide(room, uid)
          ) return false;
          const decisions = room.interactiveDecisions ?? [];
          if (decisions.some((decision) => decision.momentId === input.momentId)) return false;
          const moments = planInteractiveMoments({
            bianchi: picksForSide(room.picks, 'bianchi'),
            neri: picksForSide(room.picks, 'neri'),
            players: room.poolPlayers,
            seed: room.seed,
          });
          const moment = moments.find((item) => item.id === input.momentId);
          if (!moment || !moment.choices.some((choice) => choice.id === input.choiceId)) return false;
          const decidingUid = moment.side === 'bianchi' ? room.hostUid : room.guestUid;
          const playback = onlineInteractivePlayback(room, moments, nowMs);
          const window = playback.windows.find((item) => item.momentId === moment.id);
          if (!window) return false;
          const startsAtMs = room.startAtMs + window.startsAtOffsetMs;
          const deadlineMs = room.startAtMs + window.deadlineOffsetMs;
          let choiceId = input.choiceId;
          let playerId = input.playerId;
          if (input.auto) {
            // Timeout: qualsiasi partecipante presente fa proseguire la
            // partita anche se chi doveva decidere è disconnesso.
            if (nowMs < deadlineMs) return false;
            const protagonist = room.poolPlayers.find((player) => player.id === moment.playerId);
            const opponent = room.poolPlayers.find((player) => player.id === moment.opponentPlayerId);
            const teammate = moment.teammatePlayerId
              ? room.poolPlayers.find((player) => player.id === moment.teammatePlayerId)
              : undefined;
            if (!protagonist || !opponent) return false;
            choiceId = autoInteractiveChoice({
              moment,
              protagonist,
              opponent,
              teammate,
              seed: room.seed,
            });
            playerId = moment.kind === 'penalty' ? moment.playerId : undefined;
          } else {
            if (uid !== decidingUid) return false;
            // Piccola grazia di rete oltre la scadenza visibile.
            if (nowMs < startsAtMs - 1500 || nowMs > deadlineMs + 1500) return false;
            if (moment.kind === 'penalty') {
              const ownPlayerIds = picksForSide(room.picks, moment.side).map((pick) => pick.playerId);
              if (!playerId || !ownPlayerIds.includes(playerId)) playerId = moment.playerId;
            } else {
              playerId = undefined;
            }
          }
          const next: SimulationRoom = {
            ...room,
            interactiveDecisions: [
              ...decisions,
              {
                momentId: moment.id,
                choiceId,
                auto: input.auto === true,
                source: input.auto ? 'timeout' : 'manual',
                playerId,
                uid: decidingUid,
                decidedAtMs: nowMs,
              },
            ],
            hostLastSeenAtMs: uid === room.hostUid ? nowMs : room.hostLastSeenAtMs,
            guestLastSeenAtMs: uid === room.guestUid ? nowMs : room.guestLastSeenAtMs,
          };
          transaction.update(roomRef, simulationRoomData(next));
          return true;
        });
      },

      async submitPenaltyShootoutDecision(roomId, uid, input) {
        const actor = await currentActor();
        if (actor.uid !== uid) return false;
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        return runTransaction(db, async (transaction) => {
          const snap = await transaction.get(roomRef);
          if (!snap.exists()) return false;
          const room = mapSimulationRoom({ id: snap.id, data: () => snap.data() });
          if (
            !room ||
            !room.tournamentId ||
            room.status !== 'finished' ||
            room.scoreBianchi !== room.scoreNeri ||
            room.penaltyShootoutWinnerUid ||
            !simulationRoomSide(room, uid)
          ) return false;
          const decisions = room.penaltyShootoutDecisions ?? [];
          const state = resolveInteractivePenaltyShootout({
            seed: room.seed,
            hostUid: room.hostUid,
            guestUid: room.guestUid,
            picks: room.picks,
            poolPlayers: room.poolPlayers,
            decisions,
          });
          if (state.decided || !state.nextUid || !state.nextSide) return false;
          const kickStartedAtMs =
            state.currentKickStartedAtMs ?? room.updatedAtMs ?? nowMs;
          const deadlineMs = kickStartedAtMs + SIMULATION_PENALTY_SHOOTOUT_CHOICE_MS;
          const shooter = room.poolPlayers.find(
            (player) => player.id === state.defaultShooterPlayerId,
          );
          const keeper = room.poolPlayers.find((player) => player.id === state.keeperPlayerId);
          if (!shooter || !keeper) return false;
          const nextSide = state.nextSide;
          const additions: PenaltyShootoutDecision[] = [];
          const addShooterDecision = (choiceId: InteractiveChoiceId, playerId: string, auto: boolean) => {
            if (state.pendingShooterDecision) return;
            additions.push({
              index: state.nextIndex,
              uid: state.nextShooterUid,
              side: nextSide,
              choiceId,
              role: 'shooter',
              playerId,
              auto,
              decidedAtMs: nowMs,
            });
          };
          const addKeeperDecision = (choiceId: InteractiveChoiceId, auto: boolean) => {
            if (state.pendingKeeperDecision) return;
            additions.push({
              index: state.nextIndex,
              uid: state.nextKeeperUid,
              side: nextSide,
              choiceId,
              role: 'keeper',
              playerId: keeper.id,
              auto,
              decidedAtMs: nowMs,
            });
          };
          if (input.auto) {
            if (nowMs < deadlineMs) return false;
            const roles = input.role ? [input.role] : ['shooter', 'keeper'] as const;
            for (const role of roles) {
              if (role === 'shooter') {
                const moment = {
                  id: `shootout-${state.nextIndex}`,
                  index: state.nextIndex,
                  minute: 90,
                  side: state.nextSide,
                  kind: 'penalty' as const,
                  playerId: shooter.id,
                  playerName: shooter.name,
                  slot: 'ATT' as const,
                  opponentPlayerId: keeper.id,
                  opponentPlayerName: keeper.name,
                  title: 'Rigore spareggio',
                  description: '',
                  choices: interactiveChoicesForKind('penalty'),
                };
                addShooterDecision(
                  autoInteractiveChoice({ moment, protagonist: shooter, opponent: keeper, seed: room.seed }),
                  shooter.id,
                  true,
                );
              } else {
                addKeeperDecision(
                  penaltyKeeperDiveZone(room.seed, `shootout-${state.nextIndex}`, keeper),
                  true,
                );
              }
            }
          } else {
            if (!PENALTY_ZONES.includes(input.choiceId)) return false;
            if (nowMs > deadlineMs + 1500) return false;
            if (uid === state.nextShooterUid) {
              if (state.pendingShooterDecision) return false;
              const ownPlayerIds = picksForSide(room.picks, state.nextSide).map((pick) => pick.playerId);
              const playerId =
                input.playerId &&
                ownPlayerIds.includes(input.playerId) &&
                !state.usedShooterPlayerIds.includes(input.playerId)
                  ? input.playerId
                  : state.defaultShooterPlayerId;
              addShooterDecision(input.choiceId, playerId, false);
            } else if (uid === state.nextKeeperUid) {
              if (state.pendingKeeperDecision) return false;
              addKeeperDecision(input.choiceId, false);
            } else {
              return false;
            }
          }
          if (!additions.length) return false;
          const nextDecisions: PenaltyShootoutDecision[] = [...decisions, ...additions];
          const nextState = resolveInteractivePenaltyShootout({
            seed: room.seed,
            hostUid: room.hostUid,
            guestUid: room.guestUid,
            picks: room.picks,
            poolPlayers: room.poolPlayers,
            decisions: nextDecisions,
          });
          const next: SimulationRoom = {
            ...room,
            penaltyShootoutDecisions: nextDecisions,
            penaltyShootoutWinnerUid: nextState.winnerUid,
            penaltyScoreBianchi: nextState.penaltyA,
            penaltyScoreNeri: nextState.penaltyB,
            expiresAtMs: nowMs + 30 * 60 * 1000,
            hostLastSeenAtMs: uid === room.hostUid ? nowMs : room.hostLastSeenAtMs,
            guestLastSeenAtMs: uid === room.guestUid ? nowMs : room.guestLastSeenAtMs,
          };
          await syncTournamentFromRoomInTransaction(transaction, next);
          transaction.update(roomRef, simulationRoomData(next));
          return true;
        });
      },

      async finalizeSimulationRoom(roomId, uid, rawInput) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi registrare solo la tua sfida.');
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const roomSnap = await getDoc(roomRef);
        if (!roomSnap.exists()) throw new Error('Stanza non trovata.');
        const room = mapSimulationRoom({ id: roomSnap.id, data: () => roomSnap.data() });
        if (!room || !simulationRoomSide(room, uid)) throw new Error('Non sei in questa sfida.');
        if (room.status === 'finished' && room.resultId) return false;
        if (room.status !== 'live' || room.picks.length !== 10 || !validateSimulationRoomPicks(room)) {
          throw new Error('Sfida non ancora conclusa.');
        }
        const moments = planInteractiveMoments({
          bianchi: picksForSide(room.picks, 'bianchi'),
          neri: picksForSide(room.picks, 'neri'),
          players: room.poolPlayers,
          seed: room.seed,
        });
        const playback = onlineInteractivePlayback(room, moments, Date.now());
        if (!room.startAtMs || Date.now() < room.startAtMs + playback.totalDurationMs - 1000) {
          throw new Error('La partita online non è ancora finita.');
        }
        // Ricalcolo deterministico da snapshot/seed/pick/scelte: il
        // payload UI non può alterare risultato, voti o fantavoti.
        // Scelte mancanti a fine partita diventano automatiche.
        const buildFinal = (roomForFinal: SimulationRoom) => {
          const simulation = simulateMatch({
            bianchi: picksForSide(roomForFinal.picks, 'bianchi'),
            neri: picksForSide(roomForFinal.picks, 'neri'),
            players: roomForFinal.poolPlayers,
            seed: roomForFinal.seed,
            interactiveDecisions: roomForFinal.interactiveDecisions ?? [],
          });
          const recomputed = buildStoredSimulationResult({
            groupId: roomForFinal.groupId,
            creatorUid: roomForFinal.hostUid,
            runId: roomForFinal.runId,
            result: simulation,
            mode: 'online',
            roomId: roomForFinal.id,
            hostUid: roomForFinal.hostUid,
            guestUid: roomForFinal.guestUid,
            round: roomForFinal.round,
          });
          const validated = validateStoredSimulationResultPayload(recomputed);
          if (!validated.ok) throw new Error(validated.error);
          const existing = new Map(
            (roomForFinal.interactiveDecisions ?? []).map((decision) => [decision.momentId, decision]),
          );
          const finalPlayback = onlineInteractivePlayback(roomForFinal, moments, Date.now());
          const decisions = simulation.interactiveDecisions.map((decision) => {
            const stored = existing.get(decision.momentId);
            if (stored) return stored;
            const moment = moments.find((item) => item.id === decision.momentId);
            const window = finalPlayback.windows.find((item) => item.momentId === decision.momentId);
            return {
              ...decision,
              auto: true,
              playerId: moment?.kind === 'penalty' ? moment.playerId : decision.playerId,
              uid: moment?.side === 'bianchi' ? roomForFinal.hostUid : roomForFinal.guestUid,
              decidedAtMs: roomForFinal.startAtMs && window
                ? roomForFinal.startAtMs + window.deadlineOffsetMs
                : Date.now(),
            };
          });
          return { simulation, input: validated.value, decisions };
        };
        let { input, decisions: finalDecisions } = buildFinal(room);
        if (
          rawInput.mode !== 'online' ||
          rawInput.roomId !== room.id ||
          rawInput.round !== room.round ||
          rawInput.seed !== room.seed ||
          rawInput.runId !== room.runId
        ) {
          throw new Error('Risultato online non coerente con la stanza.');
        }
        const resultId = simulationRoomResultId(room.id, room.round);
        const resultRef = doc(db, 'simulationResults', resultId);
        return runTransaction(db, async (transaction) => {
          const [currentRoomSnap, resultSnap] = await Promise.all([
            transaction.get(roomRef),
            transaction.get(resultRef),
          ]);
          if (!currentRoomSnap.exists()) throw new Error('Stanza non trovata.');
          const currentRoom = mapSimulationRoom({
            id: currentRoomSnap.id,
            data: () => currentRoomSnap.data(),
          });
          if (!currentRoom || !simulationRoomSide(currentRoom, uid)) {
            throw new Error('Non sei in questa sfida.');
          }
          if (currentRoom.status === 'finished' && currentRoom.resultId === resultId) return false;
          if (
            currentRoom.status !== 'live' ||
            currentRoom.round !== room.round ||
            currentRoom.seed !== room.seed ||
            currentRoom.runId !== room.runId ||
            currentRoom.picks.length !== 10
          ) {
            throw new Error('La stanza è cambiata: ricarica la sfida.');
          }
          if (
            JSON.stringify(currentRoom.interactiveDecisions ?? []) !==
            JSON.stringify(room.interactiveDecisions ?? [])
          ) {
            const rebuilt = buildFinal(currentRoom);
            input = rebuilt.input;
            finalDecisions = rebuilt.decisions;
          }
          const finished: SimulationRoom = {
            ...currentRoom,
            interactiveDecisions: finalDecisions,
            status: 'finished',
            turnUid: '',
            turnDeadlineAtMs: undefined,
            scoreBianchi: input.scoreBianchi,
            scoreNeri: input.scoreNeri,
            winnerUid: input.winnerUid,
            resultId,
            hostRematchReady: false,
            guestRematchReady: false,
            expiresAtMs: Date.now() + 30 * 60 * 1000,
          };
          await syncTournamentFromRoomInTransaction(transaction, finished);
          if (!resultSnap.exists()) {
            transaction.set(resultRef, {
              groupId: input.groupId,
              creatorUid: input.creatorUid,
              runId: input.runId,
              mode: input.mode,
              roomId: input.roomId,
              hostUid: input.hostUid,
              guestUid: input.guestUid,
              winnerUid: input.winnerUid,
              round: input.round,
              seed: input.seed,
              scoreBianchi: input.scoreBianchi,
              scoreNeri: input.scoreNeri,
              bianchiPlayerIds: input.bianchiPlayerIds,
              neriPlayerIds: input.neriPlayerIds,
              playerIds: input.playerIds,
              slotsByPlayer: input.slotsByPlayer,
              goalsByPlayer: input.goalsByPlayer,
              ownGoalsByPlayer: input.ownGoalsByPlayer,
              savesByPlayer: input.savesByPlayer,
              spectacularSavesByPlayer: input.spectacularSavesByPlayer,
              votesByPlayer: input.votesByPlayer,
              fantavotiByPlayer: input.fantavotiByPlayer,
              injuredPlayerIds: input.injuredPlayerIds,
              interactiveDecisions: input.interactiveDecisions ?? [],
              mvpPlayerId: input.mvpPlayerId,
              draftBianchiOverall: input.draftBianchiOverall,
              draftBianchiChemistry: input.draftBianchiChemistry,
              draftNeriOverall: input.draftNeriOverall,
              draftNeriChemistry: input.draftNeriChemistry,
              createdAt: serverTimestamp(),
            });
          }
          transaction.update(roomRef, simulationRoomData(finished));
          transaction.delete(doc(db, 'simulationRoomMembers', currentRoom.hostUid));
          if (currentRoom.guestUid) {
            transaction.delete(doc(db, 'simulationRoomMembers', currentRoom.guestUid));
          }
          return !resultSnap.exists();
        });
      },

      async requestSimulationRoomRematch(roomId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi chiedere rivincita solo a tuo nome.');
        await assertSimulationCardsComplete(uid);
        const db = getFirebaseDb();
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          const roomSnap = await transaction.get(roomRef);
          if (!roomSnap.exists()) throw new Error('Stanza non trovata.');
          const room = mapSimulationRoom({ id: roomSnap.id, data: () => roomSnap.data() });
          if (!room || room.status !== 'finished' || !simulationRoomSide(room, uid)) {
            throw new Error('Rivincita disponibile solo a sfida conclusa.');
          }
          if (room.tournamentId) {
            throw new Error('Nel torneo non c’è rivincita: torna al tabellone.');
          }
          const hostPointerRef = doc(db, 'simulationRoomMembers', room.hostUid);
          const guestPointerRef = doc(db, 'simulationRoomMembers', room.guestUid);
          const [hostPointer, guestPointer] = await Promise.all([
            transaction.get(hostPointerRef),
            transaction.get(guestPointerRef),
          ]);
          const pointerRoomIds = [hostPointer, guestPointer].map((pointer) =>
            pointer.exists() ? stringValue(pointer.data().roomId) : '',
          );
          for (const pointerRoomId of pointerRoomIds) {
            if (pointerRoomId && pointerRoomId !== roomId) {
              const otherSnap = await transaction.get(doc(db, 'simulationRooms', pointerRoomId));
              const other = otherSnap.exists()
                ? mapSimulationRoom({ id: otherSnap.id, data: () => otherSnap.data() })
                : null;
              if (other && isActiveSimulationRoom(other)) {
                throw new Error('Uno dei due ha già un’altra stanza attiva.');
              }
            }
          }
          const hostRematchReady = uid === room.hostUid ? true : room.hostRematchReady;
          const guestRematchReady = uid === room.guestUid ? true : room.guestRematchReady;
          transaction.set(doc(db, 'simulationRoomMembers', uid), {
            uid,
            roomId,
            groupId: 'brotherhood',
            updatedAt: serverTimestamp(),
          });
          if (!hostRematchReady || !guestRematchReady) {
            transaction.update(roomRef, simulationRoomData({
              ...room,
              hostRematchReady,
              guestRematchReady,
              hostLastSeenAtMs: uid === room.hostUid ? nowMs : room.hostLastSeenAtMs,
              guestLastSeenAtMs: uid === room.guestUid ? nowMs : room.guestLastSeenAtMs,
              expiresAtMs: nowMs + 30 * 60 * 1000,
            }));
            return;
          }
          const round = room.round + 1;
          const next: SimulationRoom = {
            ...room,
            status: 'draft',
            hostReady: true,
            guestReady: true,
            picks: [],
            interactiveDecisions: [],
            penaltyShootoutDecisions: [],
            penaltyShootoutWinnerUid: '',
            penaltyScoreBianchi: 0,
            penaltyScoreNeri: 0,
            seed: simulationRoomSeed(room.id, round),
            runId: simulationRoomRunId(room.id, round),
            round,
            scoreBianchi: 0,
            scoreNeri: 0,
            winnerUid: '',
            resultId: '',
            abandonedBy: '',
            hostRematchReady: false,
            guestRematchReady: false,
            startAtMs: undefined,
            expiresAtMs: nowMs + SIMULATION_ROOM_TTL_MS,
            turnDeadlineAtMs: nowMs + SIMULATION_PICK_MS,
            hostLastSeenAtMs: uid === room.hostUid ? nowMs : room.hostLastSeenAtMs,
            guestLastSeenAtMs: uid === room.guestUid ? nowMs : room.guestLastSeenAtMs,
          };
          next.turnUid = expectedTurnUid(next);
          transaction.update(roomRef, simulationRoomData(next));
          transaction.set(hostPointerRef, {
            uid: room.hostUid,
            roomId,
            groupId: 'brotherhood',
            updatedAt: serverTimestamp(),
          });
          transaction.set(guestPointerRef, {
            uid: room.guestUid,
            roomId,
            groupId: 'brotherhood',
            updatedAt: serverTimestamp(),
          });
        });
      },
      observeGroupSimulationTournaments(groupId, onChange, onError) {
        const tournamentsQuery = query(
          collection(getFirebaseDb(), 'simulationTournaments'),
          where('groupId', '==', groupId),
        );
        return onSnapshot(
          tournamentsQuery,
          (snapshot) =>
            onChange(
              snapshot.docs
                .flatMap((item) => {
                  const tournament = mapSimulationTournament(item);
                  return tournament ? [tournament] : [];
                })
                .sort(
                  (a, b) =>
                    (b.updatedAtMs ?? b.createdAtMs ?? 0) -
                    (a.updatedAtMs ?? a.createdAtMs ?? 0),
                ),
            ),
          (error) => onError(asError(error)),
        );
      },

      async createSimulationTournament(input) {
        const actor = await currentActor();
        if (actor.uid !== input.hostUid || input.groupId !== 'brotherhood') {
          throw new Error('Puoi creare un torneo solo a tuo nome.');
        }
        const poolPlayers = input.poolPlayers.map((player) => mapSimulatorPlayer(player));
        if (
          poolPlayers.some((player) => !player) ||
          poolPlayers.length !== 10 ||
          new Set(poolPlayers.map((player) => player?.id)).size !== 10
        ) {
          throw new Error('Servono 10 compagni diversi nel pool del torneo.');
        }
        await assertSimulationCardsComplete(actor.uid);
        const db = getFirebaseDb();
        const profileSnapshots = await Promise.all(
          poolPlayers.map((player) => getDoc(doc(db, 'users', player!.id))),
        );
        if (
          profileSnapshots.some((snapshot) => {
            if (!snapshot.exists()) return true;
            const profile = mapProfile(snapshot.id, snapshot.data());
            return !isPlayableMember(profile) || profile.groupId !== 'brotherhood';
          })
        ) {
          throw new Error('Pool con membri non attivi: torneo non creato.');
        }
        const tournamentId = newSimulationRoomId();
        const nowMs = Date.now();
        const tournament: SimulationTournament = {
          id: tournamentId,
          groupId: 'brotherhood',
          hostUid: actor.uid,
          participantIds: [actor.uid],
          withdrawnIds: [],
          status: 'lobby',
          poolPlayerIds: poolPlayers.map((player) => player!.id),
          poolPlayers: poolPlayers as SimulatorPlayer[],
          matches: [],
          championUid: '',
          seed: simulationTournamentSeed(tournamentId),
          expiresAtMs: nowMs + SIMULATION_TOURNAMENT_LOBBY_TTL_MS,
        };
        await runTransaction(db, async (transaction) => {
          await assertNoOtherActiveTournament(transaction, actor.uid);
          transaction.set(doc(db, 'simulationTournaments', tournamentId), {
            ...simulationTournamentData(tournament),
            createdAt: serverTimestamp(),
          });
          transaction.set(doc(db, 'simulationTournamentMembers', actor.uid), {
            uid: actor.uid,
            tournamentId,
            groupId: 'brotherhood',
            updatedAt: serverTimestamp(),
          });
        });
        return tournamentId;
      },

      async joinSimulationTournament(tournamentId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi entrare solo a tuo nome.');
        await assertSimulationCardsComplete(uid);
        const db = getFirebaseDb();
        const tournamentRef = doc(db, 'simulationTournaments', tournamentId);
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          await assertNoOtherActiveTournament(transaction, uid, tournamentId);
          const snap = await transaction.get(tournamentRef);
          if (!snap.exists()) throw new Error('Torneo non trovato.');
          const tournament = mapSimulationTournament({
            id: snap.id,
            data: () => snap.data(),
          });
          if (!tournament || tournament.status !== 'lobby') {
            throw new Error('Torneo già avviato o non più aperto.');
          }
          if (isSimulationTournamentExpired(tournament, nowMs)) {
            throw new Error('Lobby torneo scaduta: creane o scegline un’altra.');
          }
          if (tournament.participantIds.includes(uid)) {
            throw new Error('Sei già in questo torneo.');
          }
          if (tournament.participantIds.length >= SIMULATION_TOURNAMENT_SIZE) {
            throw new Error('Torneo pieno: 8 partecipanti già dentro.');
          }
          const next: SimulationTournament = {
            ...tournament,
            participantIds: [...tournament.participantIds, uid],
            expiresAtMs: nowMs + SIMULATION_TOURNAMENT_LOBBY_TTL_MS,
          };
          transaction.update(tournamentRef, simulationTournamentData(next));
          transaction.set(doc(db, 'simulationTournamentMembers', uid), {
            uid,
            tournamentId,
            groupId: 'brotherhood',
            updatedAt: serverTimestamp(),
          });
        });
      },

      async leaveSimulationTournament(tournamentId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi uscire solo a tuo nome.');
        const db = getFirebaseDb();
        const tournamentRef = doc(db, 'simulationTournaments', tournamentId);
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          const snap = await transaction.get(tournamentRef);
          if (!snap.exists()) {
            transaction.delete(doc(db, 'simulationTournamentMembers', uid));
            return;
          }
          const tournament = mapSimulationTournament({
            id: snap.id,
            data: () => snap.data(),
          });
          if (!tournament || !tournament.participantIds.includes(uid)) {
            throw new Error('Non sei in questo torneo.');
          }
          if (tournament.status === 'lobby') {
            const participantIds = tournament.participantIds.filter((id) => id !== uid);
            const next: SimulationTournament = {
              ...tournament,
              participantIds,
              hostUid:
                tournament.hostUid === uid
                  ? participantIds[0] ?? tournament.hostUid
                  : tournament.hostUid,
              status: participantIds.length ? 'lobby' : 'cancelled',
              expiresAtMs: nowMs + SIMULATION_TOURNAMENT_LOBBY_TTL_MS,
            };
            transaction.update(tournamentRef, simulationTournamentData(next));
            transaction.delete(doc(db, 'simulationTournamentMembers', uid));
            return;
          }
          if (tournament.status !== 'active') {
            transaction.delete(doc(db, 'simulationTournamentMembers', uid));
            return;
          }
          const pending = tournament.matches.find(
            (match) =>
              !match.winnerUid &&
              (match.playerAUid === uid || match.playerBUid === uid),
          );
          const opponent = pending ? tournamentMatchOpponentUid(pending, uid) : '';
          let roomToClose: SimulationRoom | null = null;
          if (pending?.roomId) {
            const roomSnap = await transaction.get(
              doc(db, 'simulationRooms', pending.roomId),
            );
            if (roomSnap.exists()) {
              roomToClose = mapSimulationRoom({
                id: roomSnap.id,
                data: () => roomSnap.data(),
              });
            }
          }
          const next = withdrawFromSimulationTournament(tournament, uid, nowMs);
          if (
            roomToClose &&
            isActiveSimulationRoom(roomToClose) &&
            opponent
          ) {
            const closed: SimulationRoom = {
              ...roomToClose,
              status: 'abandoned',
              abandonedBy: uid,
              winnerUid: opponent,
              turnUid: '',
              turnDeadlineAtMs: undefined,
            };
            transaction.update(
              doc(db, 'simulationRooms', roomToClose.id),
              simulationRoomData(closed),
            );
            transaction.delete(doc(db, 'simulationRoomMembers', roomToClose.hostUid));
            if (roomToClose.guestUid) {
              transaction.delete(doc(db, 'simulationRoomMembers', roomToClose.guestUid));
            }
          }
          transaction.update(tournamentRef, simulationTournamentData(next));
          transaction.delete(doc(db, 'simulationTournamentMembers', uid));
          releaseDecidedTournamentPointers(transaction, tournament, next);
        });
      },

      async startSimulationTournament(tournamentId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi avviare solo a tuo nome.');
        const db = getFirebaseDb();
        const tournamentRef = doc(db, 'simulationTournaments', tournamentId);
        const beforeSnap = await getDoc(tournamentRef);
        if (!beforeSnap.exists()) throw new Error('Torneo non trovato.');
        const before = mapSimulationTournament({
          id: beforeSnap.id,
          data: () => beforeSnap.data(),
        });
        if (!before) throw new Error('Torneo non valido.');
        // Tutti devono avere ancora le carte complete all'avvio.
        for (const participantId of before.participantIds) {
          await assertSimulationCardsComplete(participantId);
        }
        const nowMs = Date.now();
        await runTransaction(db, async (transaction) => {
          const snap = await transaction.get(tournamentRef);
          if (!snap.exists()) throw new Error('Torneo non trovato.');
          const tournament = mapSimulationTournament({
            id: snap.id,
            data: () => snap.data(),
          });
          if (!tournament || tournament.status !== 'lobby') {
            throw new Error('Torneo già avviato o chiuso.');
          }
          if (tournament.hostUid !== uid) {
            throw new Error('Solo chi ha creato il torneo può avviarlo.');
          }
          if (isSimulationTournamentExpired(tournament, nowMs)) {
            throw new Error('Lobby torneo scaduta.');
          }
          if (tournament.participantIds.length !== SIMULATION_TOURNAMENT_SIZE) {
            throw new Error(
              `Servono 8 partecipanti: ora ${tournament.participantIds.length}/8.`,
            );
          }
          const next: SimulationTournament = {
            ...tournament,
            status: 'active',
            matches: createSimulationTournamentBracket(
              tournament.participantIds,
              tournament.seed,
            ),
            startedAtMs: nowMs,
            expiresAtMs: nowMs + SIMULATION_TOURNAMENT_ACTIVE_TTL_MS,
          };
          transaction.update(tournamentRef, simulationTournamentData(next));
        });
      },

      async openSimulationTournamentMatch(tournamentId, matchId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi aprire solo la tua sfida.');
        await assertSimulationCardsComplete(uid);
        const db = getFirebaseDb();
        const tournamentRef = doc(db, 'simulationTournaments', tournamentId);
        const roomId = simulationTournamentRoomId(tournamentId, matchId);
        const roomRef = doc(db, 'simulationRooms', roomId);
        const nowMs = Date.now();
        return runTransaction(db, async (transaction) => {
          const [tournamentSnap, roomSnap, ownPointerSnap] = await Promise.all([
            transaction.get(tournamentRef),
            transaction.get(roomRef),
            transaction.get(doc(db, 'simulationRoomMembers', uid)),
          ]);
          if (!tournamentSnap.exists()) throw new Error('Torneo non trovato.');
          const tournament = mapSimulationTournament({
            id: tournamentSnap.id,
            data: () => tournamentSnap.data(),
          });
          if (!tournament || tournament.status !== 'active') {
            throw new Error('Torneo non attivo.');
          }
          if (isSimulationTournamentExpired(tournament, nowMs)) {
            throw new Error('Torneo scaduto.');
          }
          const match = tournament.matches.find((item) => item.id === matchId);
          if (!match || (match.playerAUid !== uid && match.playerBUid !== uid)) {
            throw new Error('Questa sfida torneo non è tua.');
          }
          if (match.winnerUid) throw new Error('Sfida torneo già decisa.');
          if (!isTournamentMatchPlayable(match)) {
            throw new Error('Aspetta che il tabellone definisca entrambi i giocatori.');
          }
          if (tournament.withdrawnIds.includes(uid)) {
            throw new Error('Ti sei ritirato da questo torneo.');
          }
          if (ownPointerSnap.exists()) {
            const pointerRoomId = stringValue(ownPointerSnap.data().roomId);
            if (pointerRoomId && pointerRoomId !== roomId) {
              const otherSnap = await transaction.get(
                doc(db, 'simulationRooms', pointerRoomId),
              );
              const other = otherSnap.exists()
                ? mapSimulationRoom({ id: otherSnap.id, data: () => otherSnap.data() })
                : null;
              if (other && isActiveSimulationRoom(other)) {
                const expired =
                  (other.status === 'open' || other.status === 'ready') &&
                  Boolean(other.expiresAtMs && other.expiresAtMs <= nowMs);
                if (!expired) {
                  throw new Error('Hai già una stanza o sfida attiva: chiudila prima.');
                }
              }
            }
          }
          const existingRoom = roomSnap.exists()
            ? mapSimulationRoom({ id: roomSnap.id, data: () => roomSnap.data() })
            : null;
          if (
            existingRoom &&
            (existingRoom.status === 'finished' || existingRoom.status === 'abandoned')
          ) {
            const next = syncSimulationTournamentRoom(tournament, existingRoom, nowMs);
            if (JSON.stringify(next.matches) !== JSON.stringify(tournament.matches)) {
              transaction.update(tournamentRef, simulationTournamentData(next));
              releaseDecidedTournamentPointers(transaction, tournament, next);
            }
            return roomId;
          }
          const room: SimulationRoom = {
            id: roomId,
            groupId: 'brotherhood',
            hostUid: match.playerAUid,
            guestUid: match.playerBUid,
            participantIds: [match.playerAUid, match.playerBUid],
            status:
              existingRoom &&
              (existingRoom.status === 'draft' || existingRoom.status === 'live')
                ? existingRoom.status
                : 'ready',
            poolPlayerIds: tournament.poolPlayerIds,
            poolPlayers: tournament.poolPlayers,
            hostReady: existingRoom?.hostReady ?? false,
            guestReady: existingRoom?.guestReady ?? false,
            turnUid: existingRoom?.turnUid ?? '',
            picks: existingRoom?.picks ?? [],
            seed: simulationRoomSeed(roomId, 1),
            runId: simulationRoomRunId(roomId, 1),
            round: 1,
            scoreBianchi: existingRoom?.scoreBianchi ?? 0,
            scoreNeri: existingRoom?.scoreNeri ?? 0,
            winnerUid: '',
            resultId: '',
            abandonedBy: '',
            hostRematchReady: false,
            guestRematchReady: false,
            tournamentId,
            tournamentMatchId: matchId,
            expiresAtMs:
              existingRoom &&
              (existingRoom.status === 'draft' || existingRoom.status === 'live')
                ? existingRoom.expiresAtMs
                : nowMs + SIMULATION_ROOM_TTL_MS,
            turnDeadlineAtMs: existingRoom?.turnDeadlineAtMs,
            startAtMs: existingRoom?.startAtMs,
            hostLastSeenAtMs:
              uid === match.playerAUid ? nowMs : existingRoom?.hostLastSeenAtMs,
            guestLastSeenAtMs:
              uid === match.playerBUid ? nowMs : existingRoom?.guestLastSeenAtMs,
            createdAtMs: existingRoom?.createdAtMs,
          };
          if (!existingRoom) {
            transaction.set(roomRef, {
              ...simulationRoomData(room),
              createdAt: serverTimestamp(),
            });
          } else if (
            existingRoom.status === 'expired' ||
            existingRoom.status === 'cancelled' ||
            existingRoom.status === 'open' ||
            (existingRoom.status === 'ready' &&
              Boolean(existingRoom.expiresAtMs && existingRoom.expiresAtMs <= nowMs))
          ) {
            // Riapertura dopo scadenza pre-draft: stessa stanza/seed,
            // pick azzerati e nuova finestra per segnare Pronto.
            transaction.update(roomRef, simulationRoomData({
              ...room,
              status: 'ready',
              hostReady: false,
              guestReady: false,
              turnUid: '',
              picks: [],
              interactiveDecisions: [],
              penaltyShootoutDecisions: [],
              penaltyShootoutWinnerUid: '',
              penaltyScoreBianchi: 0,
              penaltyScoreNeri: 0,
              turnDeadlineAtMs: undefined,
              startAtMs: undefined,
            }));
          }
          if (!match.roomId || match.status !== 'live') {
            const next: SimulationTournament = {
              ...tournament,
              matches: tournament.matches.map((item) =>
                item.id === matchId
                  ? { ...item, roomId, status: room.status === 'live' ? 'live' : 'ready' }
                  : item,
              ),
            };
            transaction.update(tournamentRef, simulationTournamentData(next));
          }
          transaction.set(doc(db, 'simulationRoomMembers', uid), {
            uid,
            roomId,
            groupId: 'brotherhood',
            updatedAt: serverTimestamp(),
          });
          return roomId;
        });
      },

      async syncSimulationTournamentMatch(tournamentId, matchId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) return false;
        const db = getFirebaseDb();
        const tournamentRef = doc(db, 'simulationTournaments', tournamentId);
        const roomId = simulationTournamentRoomId(tournamentId, matchId);
        return runTransaction(db, async (transaction) => {
          const [tournamentSnap, roomSnap] = await Promise.all([
            transaction.get(tournamentRef),
            transaction.get(doc(db, 'simulationRooms', roomId)),
          ]);
          if (!tournamentSnap.exists() || !roomSnap.exists()) return false;
          const tournament = mapSimulationTournament({
            id: tournamentSnap.id,
            data: () => tournamentSnap.data(),
          });
          const room = mapSimulationRoom({
            id: roomSnap.id,
            data: () => roomSnap.data(),
          });
          if (!tournament || !room || !tournament.participantIds.includes(uid)) {
            return false;
          }
          const next = syncSimulationTournamentRoom(tournament, room, Date.now());
          if (JSON.stringify(next.matches) === JSON.stringify(tournament.matches)) {
            return false;
          }
          transaction.update(tournamentRef, simulationTournamentData(next));
          releaseDecidedTournamentPointers(transaction, tournament, next);
          return true;
        });
      },

      async expireSimulationTournament(tournamentId, uid) {
        const actor = await currentActor();
        if (actor.uid !== uid) return false;
        const db = getFirebaseDb();
        const tournamentRef = doc(db, 'simulationTournaments', tournamentId);
        const nowMs = Date.now();
        return runTransaction(db, async (transaction) => {
          const snap = await transaction.get(tournamentRef);
          if (!snap.exists()) return false;
          const tournament = mapSimulationTournament({
            id: snap.id,
            data: () => snap.data(),
          });
          if (!tournament || !isSimulationTournamentExpired(tournament, nowMs)) {
            return false;
          }
          const next: SimulationTournament = {
            ...tournament,
            status: 'expired',
          };
          transaction.update(tournamentRef, simulationTournamentData(next));
          deleteTournamentPointers(transaction, tournament.participantIds);
          return true;
        });
      },

    },

    backup: {
      async exportGroupBackup(groupId) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) {
          throw new Error('Solo l’admin Domenico può scaricare il backup dati.');
        }
        const nowMs = Date.now();
        const [users, avatarClaims, groups, matchDocs, pollDocs, cardRatingDocs, simulationResultDocs, simulationRoomDocs, simulationTournamentDocs] =
          await Promise.all([
            readBackupCollection(['users']),
            readBackupCollection(['avatarClaims']),
            readBackupCollection(['groups']),
            readBackupCollection(['matches']),
            readBackupCollection(['polls']),
            readBackupCollection(['cardRatings']),
            readBackupCollection(['simulationResults']),
            readBackupCollection(['simulationRooms']),
            readBackupCollection(['simulationTournaments']),
          ]);
        const matches = await Promise.all(
          matchDocs
            .filter((match) => match.data.groupId === groupId)
            .map(async (match) => ({
              ...match,
              votes: shouldIncludeMatchVotes(match.data, nowMs)
                ? await readBackupCollection(['matches', match.id, 'votes'])
                : [],
              awardVotes: shouldIncludeMatchVotes(match.data, nowMs)
                ? await readBackupCollection(['matches', match.id, 'awardVotes'])
                : [],
            })),
        );
        const polls = await Promise.all(
          pollDocs
            .filter((poll) => poll.data.groupId === groupId)
            .map(async (poll) => {
              const [carDrivers, rideRequests] = await Promise.all([
                readBackupCollection(['polls', poll.id, 'carDrivers']),
                readBackupCollection(['polls', poll.id, 'rideRequests']),
              ]);
              return { ...poll, carDrivers, rideRequests };
            }),
        );
        return buildBackup({
          exportedAt: new Date(nowMs).toISOString(),
          groupId,
          users: users.filter((user) => user.data.groupId === groupId),
          avatarClaims,
          groups: groups.filter((group) => group.id === groupId),
          matches,
          polls,
          cardRatings: cardRatingDocs.filter((rating) => rating.data.groupId === groupId),
          simulationResults: simulationResultDocs.filter(
            (result) => result.data.groupId === groupId,
          ),
          simulationRooms: simulationRoomDocs.filter(
            (room) => room.data.groupId === groupId,
          ),
          simulationTournaments: simulationTournamentDocs.filter(
            (tournament) => tournament.data.groupId === groupId,
          ),
        });
      },
    },
  };
}
