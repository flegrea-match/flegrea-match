import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  AVATAR_PRESETS,
  avatarOccupiedMessage,
  avatarPresetFromUrl,
  getAvatarClaimStatus,
  type AvatarClaim,
  type AvatarPreset,
} from '../domain/avatars';
import { AVATAR_GRADIENTS, DEFAULT_MATCH_LOCATION, DEFAULT_VOTE, FIVE_A_SIDE_LOCATIONS } from '../domain/constants';
import { defaultPricePerPerson, isKnownFiveASideLocation } from '../domain/locations';
import { canEnterResult, formatMatchDateLabel, isAdminEmail } from '../domain/matchManagement';
import { canEditYoutubeLinks } from '../domain/youtubeLinks';
import { shouldRecordLastSeen } from '../domain/lastSeen';
import {
  TEST_ACCOUNT_READ_ONLY_MESSAGE,
  isTestAccountEmail,
  isTestAccountProfile,
  testAccountUids,
} from '../domain/testAccount';
import {
  sanitizeAvatarClaimsForTestAccounts,
  sanitizeAwardVotesForTestAccounts,
  sanitizeCardRatingsForTestAccounts,
  sanitizeCarpoolForTestAccounts,
  sanitizeMatchForTestAccounts,
  sanitizeMatchVotesForTestAccounts,
  sanitizePollForTestAccounts,
  sanitizeSimulationResultsForTestAccounts,
  sanitizeSimulationRoomsForTestAccounts,
  sanitizeSimulationTournamentsForTestAccounts,
} from '../domain/testAccountData';
import {
  canVoteInMatch,
  getDerivedMatchState,
  getVotingTargets,
  sortMatchesDescending, getNearestMatch } from '../domain/matchState';
import type { PushEventInput, PushStatus } from '../domain/push';
import {
  getMemberCapacity,
  getPlayedPlayerIds,
  getSelectedPlayerIds,
  getSelectionStatus,
  getWaitlistPlayerIds,
} from '../domain/selection';
import type { AdminMatchCorrectionInput, AdminProfilePatch } from '../domain/admin';
import { computePlayerInsights, type PlayerInsights } from '../domain/playerInsights';
import { getOpenVotingMatches, isEffectivelyCompleted, isVotingOpen } from '../domain/voting';
import type { AwardChoices, MatchAwardVote } from '../domain/awardVotes';
import { getMatchPhase } from '../domain/matchPhase';
import { computePlayerStats, rankPlayers, withPlayerHistories } from '../domain/stats';
import type { BalancedTeamsProposal } from '../domain/balancedTeams';
import type { InitialMatchSetup } from '../domain/createMatchSetup';
import type { PitchTeam } from '../domain/matchRoles';
import {
  cardRatingId,
  removeCardRating,
  sameCardRatingInput,
  upsertCardRating,
  type CardRating,
  type CardRatingKind,
  type CardRatingStars,
  type CardRatingValues,
} from '../domain/playerCard';
import type { StoredSimulationResult } from '../domain/simulationStats';
import type { SimulationRoom } from '../domain/simulationRooms';
import type { SimulationTournament } from '../domain/simulationTournaments';
import { isActiveSimulationRoom } from '../domain/simulationRooms';
import type { InteractiveChoiceId, SimulatorPlayer } from '../domain/matchSimulator';
import type {
  AppTab,
  AuthUser,
  CarpoolState,
  MatchFormation,
  MatchMode,
  EditMatchInput,
  MatchPoll,
  MatchRecord,
  PollKind,
  MatchResultInput,
  MatchVote,
  Player,
  Role,
  RsvpStatus,
  ScreenMode,
  StatSortKey,
  UserProfile,
} from '../domain/types';
import { ACTIVE_GROUP_ID, repositories } from './container';

/**
 * Stato condiviso dell'app. Le feature non conoscono Firebase:
 * leggono dati già mappati e chiamano azioni esposte da questo hook.
 */

const EMPTY_VOTES: MatchVote[] = [];
const EMPTY_AWARD_VOTES: MatchAwardVote[] = [];

function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}



export function useBrotherhoodState() {
  const [requestedScreenMode, setScreenMode] = useState<ScreenMode>('app');
  const [now, setNow] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileSnapshot, setProfileSnapshot] = useState<{
    uid: string;
    profile: UserProfile | null;
  } | null>(null);
  const profile = profileSnapshot && profileSnapshot.uid === authUser?.uid ? profileSnapshot.profile : null;
  const profileReady = Boolean(authUser && profileSnapshot?.uid === authUser.uid);
  // Dipendenza primitiva per i listener Firestore: onAuthStateChanged
  // può riemettere un nuovo oggetto per lo stesso utente (refresh
  // token) e non deve far chiudere/riaprire tutte le sottoscrizioni.
  const authUid = authUser?.uid ?? null;
  const [dataError, setDataError] = useState<string | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [playerName, setPlayerName] = useState('');
  const [jerseyNumber, setJerseyNumber] = useState('');
  const [favoriteRoles, setFavoriteRoles] = useState<Role[]>([]);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarPresetId, setAvatarPresetId] = useState<string | null>(null);
  const [avatarGradient, setAvatarGradient] = useState<string>(AVATAR_GRADIENTS[0]);
  const [profileSaving, setProfileSaving] = useState(false);
  const hydratedProfileUid = useRef<string | null>(null);
  const lastSeenAttemptByUid = useRef<Record<string, number>>({});

  const [rawPlayers, setRawPlayers] = useState<Player[]>([]);
  const [rawAvatarClaims, setRawAvatarClaims] = useState<AvatarClaim[]>([]);
  const [avatarClaimWarning, setAvatarClaimWarning] = useState<string | null>(null);
  const ensuredAvatarClaimKey = useRef<string | null>(null);
  const [rawMatches, setRawMatches] = useState<MatchRecord[]>([]);
  const [matchesLoaded, setMatchesLoaded] = useState(false);
  const [rawPolls, setRawPolls] = useState<MatchPoll[]>([]);
  const [rawCarpoolByPollId, setRawCarpoolByPollId] = useState<Record<string, CarpoolState>>({});
  const [pollSaving, setPollSaving] = useState(false);
  const [allProfiles, setAllProfiles] = useState<UserProfile[]>([]);
  const [adminSaving, setAdminSaving] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatus>('unsupported');
  const [pushLoading, setPushLoading] = useState(false);
  const initialDeepLink = useRef<string | null>(
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('view'),
  );
  const initialDeepLinkMatchId = useRef<string | null>(
    typeof window === 'undefined'
      ? null
      : new URLSearchParams(window.location.search).get('matchId'),
  );
  const deepLinkHandled = useRef(false);
  const [rawVotesByMatchId, setRawVotesByMatchId] = useState<Record<string, MatchVote[]>>({});
  const [rawAwardVotesByMatchId, setRawAwardVotesByMatchId] = useState<Record<string, MatchAwardVote[]>>({});
  const [draftAwardChoices, setDraftAwardChoices] = useState<{ matchId: string; choices: AwardChoices } | null>(null);
  const [rawCardRatings, setRawCardRatings] = useState<CardRating[]>([]);
  const [cardRatingsLoaded, setCardRatingsLoaded] = useState(false);
  const [cardRatingsError, setCardRatingsError] = useState<string | null>(null);
  const [cardRatingsRetryKey, setCardRatingsRetryKey] = useState(0);
  const [cardRatingSaving, setCardRatingSaving] = useState(false);
  const cardRatingSaveInFlight = useRef<Set<string>>(new Set());
  const [rawSimulationResults, setRawSimulationResults] = useState<StoredSimulationResult[]>([]);
  const [rawSimulationRooms, setRawSimulationRooms] = useState<SimulationRoom[]>([]);
  const [rawSimulationTournaments, setRawSimulationTournaments] = useState<SimulationTournament[]>([]);
  const [simulatorLaunchMode, setSimulatorLaunchMode] = useState<'solo' | 'online' | 'tournament'>('solo');

  // FlegreaTester: riconosciuto da email/flag, mai giocatore. I dati
  // grezzi restano solo per nomi avatar/admin; tutta la UI usa le
  // versioni ripulite qui sotto (anche per eventuali dati legacy).
  const isTestAccountUser =
    isTestAccountProfile(profile) || isTestAccountEmail(authUser?.email);
  const testAccountIds = useMemo(() => {
    const ids = testAccountUids(rawPlayers);
    if (isTestAccountUser && authUid) ids.add(authUid);
    return ids;
  }, [authUid, isTestAccountUser, rawPlayers]);
  const avatarClaims = useMemo(
    () => sanitizeAvatarClaimsForTestAccounts(rawAvatarClaims, testAccountIds),
    [rawAvatarClaims, testAccountIds],
  );
  const matches = useMemo(
    () => rawMatches.map((match) => sanitizeMatchForTestAccounts(match, testAccountIds)),
    [rawMatches, testAccountIds],
  );
  const polls = useMemo(
    () => rawPolls.map((poll) => sanitizePollForTestAccounts(poll, testAccountIds)),
    [rawPolls, testAccountIds],
  );
  const carpoolByPollId = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(rawCarpoolByPollId).map(([pollId, state]) => [
          pollId,
          sanitizeCarpoolForTestAccounts(state, testAccountIds),
        ]),
      ) as Record<string, CarpoolState>,
    [rawCarpoolByPollId, testAccountIds],
  );
  const votesByMatchId = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(rawVotesByMatchId).map(([matchId, votes]) => [
          matchId,
          sanitizeMatchVotesForTestAccounts(votes, testAccountIds),
        ]),
      ) as Record<string, MatchVote[]>,
    [rawVotesByMatchId, testAccountIds],
  );
  const awardVotesByMatchId = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(rawAwardVotesByMatchId).map(([matchId, votes]) => [
          matchId,
          sanitizeAwardVotesForTestAccounts(votes, testAccountIds),
        ]),
      ) as Record<string, MatchAwardVote[]>,
    [rawAwardVotesByMatchId, testAccountIds],
  );
  const cardRatings = useMemo(
    () => sanitizeCardRatingsForTestAccounts(rawCardRatings, testAccountIds),
    [rawCardRatings, testAccountIds],
  );
  const simulationResults = useMemo(
    () => sanitizeSimulationResultsForTestAccounts(rawSimulationResults, testAccountIds),
    [rawSimulationResults, testAccountIds],
  );
  const simulationRooms = useMemo(
    () => sanitizeSimulationRoomsForTestAccounts(rawSimulationRooms, testAccountIds),
    [rawSimulationRooms, testAccountIds],
  );
  const simulationTournaments = useMemo(
    () => sanitizeSimulationTournamentsForTestAccounts(rawSimulationTournaments, testAccountIds),
    [rawSimulationTournaments, testAccountIds],
  );

  const [newMatchMode, setNewMatchMode] = useState<MatchMode>('5v5');
  const [newMatchDate, setNewMatchDate] = useState(todayIso());
  const [newMatchTime, setNewMatchTime] = useState('21:00');
  const [newMatchLocation, setNewMatchLocation] = useState(DEFAULT_MATCH_LOCATION);
  const [newMatchPricePerPerson, setNewMatchPricePerPerson] = useState('6');
  const [matchSaving, setMatchSaving] = useState(false);
  const [slotSavingMatchId, setSlotSavingMatchId] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [draftVoteOverrides, setDraftVoteOverrides] = useState<{
    matchId: string;
    votes: Record<string, number>;
  } | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [selectedResultMatchId, setSelectedResultMatchId] = useState<string | null>(null);

  const [sortBy, setSortBy] = useState<StatSortKey>('mediaFantavoto');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);

  const triggerToast = useCallback((message: string) => setToastMessage(message), []);

  // Stato Programmata/In corso/Terminata aggiornato mentre l'app è aperta:
  // una partita scheduled diventa Terminata a inizio+1h senza ricaricare.
  useEffect(() => {
    const updateNow = () => setNow(Date.now());
    const timer = setInterval(updateNow, 30_000);
    document.addEventListener('visibilitychange', updateNow);
    window.addEventListener('focus', updateNow);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', updateNow);
      window.removeEventListener('focus', updateNow);
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3400);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(
    () =>
      repositories.auth.observeAuth(
        (user) => {
          setAuthUser(user);
          setAuthReady(true);
          if (!user) {
            setProfileSnapshot(null);
            setRawPlayers([]);
            setRawAvatarClaims([]);
            setAvatarClaimWarning(null);
            ensuredAvatarClaimKey.current = null;
            setRawMatches([]);
            setMatchesLoaded(false);
            setRawPolls([]);
            setRawCarpoolByPollId({});
            setAllProfiles([]);
            setPushStatus('unsupported');
            setRawVotesByMatchId({});
            setRawAwardVotesByMatchId({});
            setDraftAwardChoices(null);
            setRawCardRatings([]);
            setRawSimulationResults([]);
            setRawSimulationRooms([]);
            setRawSimulationTournaments([]);
            setDraftVoteOverrides(null);
            setIsEditingProfile(false);
            hydratedProfileUid.current = null;
          }
        },
        (error) => {
          setAuthReady(true);
          setAuthError(error.message);
        },
      ),
    [],
  );

  useEffect(() => {
    if (!authUid) return undefined;
    return repositories.profiles.observeProfile(
      authUid,
      (nextProfile) => {
        setProfileSnapshot({ uid: authUid, profile: nextProfile });
        setDataError(null);
      },
      (error) => {
        setProfileSnapshot({ uid: authUid, profile: null });
        setDataError(`Profilo: ${error.message}`);
      },
    );
  }, [authUid]);

  const isAdminUser = isAdminEmail(authUser?.email);
  const isSuspended = Boolean(profile?.suspended && !isAdminUser);
  const profileUid = profile?.uid;
  const profileLastSeenAtMs = profile?.lastSeenAtMs;

  // Ultimo accesso per il Pannello admin: login/apertura e ritorno
  // in primo piano, con throttle di 5 minuti lato client. Non è un
  // heartbeat continuo mentre l'app resta aperta.
  useEffect(() => {
    if (!authUid || !profileReady || profileUid !== authUid) return undefined;
    const recordLastSeen = () => {
      if (document.visibilityState !== 'visible') return;
      const nowMs = Date.now();
      if (
        !shouldRecordLastSeen({
          lastSeenAtMs: profileLastSeenAtMs,
          lastAttemptAtMs: lastSeenAttemptByUid.current[authUid],
          nowMs,
        })
      ) {
        return;
      }
      lastSeenAttemptByUid.current[authUid] = nowMs;
      void repositories.profiles.recordLastSeen(authUid).catch(() => undefined);
    };
    const recordWhenVisible = () => {
      if (document.visibilityState === 'visible') recordLastSeen();
    };
    recordLastSeen();
    document.addEventListener('visibilitychange', recordWhenVisible);
    window.addEventListener('focus', recordLastSeen);
    return () => {
      document.removeEventListener('visibilitychange', recordWhenVisible);
      window.removeEventListener('focus', recordLastSeen);
    };
  }, [authUid, profileLastSeenAtMs, profileReady, profileUid]);

  useEffect(() => {
    if (!authUid || isSuspended) return undefined;
    // Giocatori anche in onboarding: servono i nomi dei proprietari
    // degli avatar campione già occupati.
    const unsubscribePlayers = repositories.players.observeGroupPlayers(
      ACTIVE_GROUP_ID,
      (players) => { setRawPlayers(players); },
      (error) => setDataError(`Giocatori: ${error.message}`),
    );
    const unsubscribeAvatarClaims = repositories.profiles.observeAvatarClaims(
      (claims) => { setRawAvatarClaims(claims); },
      (error) => setDataError(`Avatar: ${error.message}`),
    );
    return () => {
      unsubscribePlayers();
      unsubscribeAvatarClaims();
    };
  }, [authUid, isSuspended]);

  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted || isSuspended) return undefined;
    return repositories.matches.observeGroupMatches(
      ACTIVE_GROUP_ID,
      (nextMatches) => {
        setRawMatches(nextMatches);
        setMatchesLoaded(true);
      },
      (error) => setDataError(`Partite: ${error.message}`),
    );
  }, [authUid, isSuspended, profile?.isProfileCompleted]);

  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted || isSuspended) return undefined;
    return repositories.cardRatings.observeGroupCardRatings(
      ACTIVE_GROUP_ID,
      (ratings) => {
        setRawCardRatings(ratings);
        setCardRatingsLoaded(true);
        setCardRatingsError(null);
      },
      (error) => {
        // Non azzerare le valutazioni già ricevute: un errore permessi
        // non deve far sembrare gli overall resettati/provvisori.
        setCardRatingsError(error.message);
        setDataError(`Carte: ${error.message}`);
      },
    );
  }, [authUid, cardRatingsRetryKey, isSuspended, profile?.isProfileCompleted]);

  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted || isSuspended) return undefined;
    return repositories.simulations.observeGroupSimulationResults(
      ACTIVE_GROUP_ID,
      setRawSimulationResults,
      (error) => setDataError(`Classifica Simulatore: ${error.message}`),
    );
  }, [authUid, isSuspended, profile?.isProfileCompleted]);

  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted || isSuspended) return undefined;
    return repositories.simulations.observeGroupSimulationRooms(
      ACTIVE_GROUP_ID,
      setRawSimulationRooms,
      (error) => setDataError(`Stanze online: ${error.message}`),
    );
  }, [authUid, isSuspended, profile?.isProfileCompleted]);

  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted || isSuspended) return undefined;
    return repositories.simulations.observeGroupSimulationTournaments(
      ACTIVE_GROUP_ID,
      setRawSimulationTournaments,
      (error) => setDataError(`Torneo online: ${error.message}`),
    );
  }, [authUid, isSuspended, profile?.isProfileCompleted]);

  // Presenza stanza online: heartbeat finché l'app è aperta e sono in
  // una stanza attiva, così l'avversario vede online/offline reale.
  const myActiveSimulationRoomId = authUid
    ? simulationRooms.find(
        (room) => isActiveSimulationRoom(room) && room.participantIds.includes(authUid),
      )?.id
    : undefined;
  useEffect(() => {
    if (!authUid || !myActiveSimulationRoomId || isSuspended) return undefined;
    const beat = () => {
      if (document.visibilityState === 'visible') {
        void repositories.simulations
          .heartbeatSimulationRoom(myActiveSimulationRoomId, authUid)
          .catch(() => undefined);
      }
    };
    beat();
    const timer = window.setInterval(beat, 15_000);
    document.addEventListener('visibilitychange', beat);
    window.addEventListener('focus', beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', beat);
      window.removeEventListener('focus', beat);
    };
  }, [authUid, isSuspended, myActiveSimulationRoomId]);

  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted || isSuspended) return undefined;
    return repositories.polls.observeGroupPolls(
      ACTIVE_GROUP_ID,
      (nextPolls) => setRawPolls(nextPolls),
      (error) => setDataError(`Sondaggi: ${error.message}`),
    );
  }, [authUid, isSuspended, profile?.isProfileCompleted]);

  const carpoolPollIds = polls
    .filter((poll) => poll.kind === 'carpool')
    .map((poll) => poll.id)
    .join(',');
  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted || isSuspended || !carpoolPollIds) {
      return undefined;
    }
    const unsubscribes = carpoolPollIds.split(',').map((pollId) =>
      repositories.polls.observeCarpool(
        pollId,
        (state) =>
          setRawCarpoolByPollId((current) => ({ ...current, [pollId]: state })),
        (error) => setDataError(`Auto: ${error.message}`),
      ),
    );
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [authUid, carpoolPollIds, isSuspended, profile?.isProfileCompleted]);

  useEffect(() => {
    if (!authUid || !isAdminUser) return undefined;
    return repositories.profiles.observeAllProfiles(
      (profiles) => setAllProfiles(profiles),
      (error) => setDataError(`Admin membri: ${error.message}`),
    );
  }, [authUid, isAdminUser]);

  const refreshPushStatus = useCallback(async () => {
    try {
      setPushStatus(await repositories.push.getStatus(authUid ?? undefined));
    } catch {
      setPushStatus('unsupported');
    }
  }, [authUid]);

  useEffect(() => {
    if (authUid && profile?.isProfileCompleted) {
      repositories.push.getStatus(authUid).then(setPushStatus).catch(() => setPushStatus('unsupported'));
    }
  }, [authUid, profile?.isProfileCompleted, refreshPushStatus]);

  const hydrateProfileForm = useCallback((nextProfile: UserProfile | null, accountEmail: string) => {
    setPlayerName(nextProfile?.name ?? '');
    setJerseyNumber(nextProfile?.jerseyNumber ? String(nextProfile.jerseyNumber) : '');
    setFavoriteRoles(nextProfile?.favoriteRoles ?? []);
    const testAccount = isTestAccountProfile(nextProfile) || isTestAccountEmail(accountEmail);
    setAvatarPreview(testAccount ? null : nextProfile?.avatarUrl || null);
    setAvatarPresetId(
      testAccount
        ? null
        : AVATAR_PRESETS.find((preset) => preset.src === nextProfile?.avatarUrl)?.id ?? null,
    );
    setAvatarGradient(nextProfile?.avatarGradient || AVATAR_GRADIENTS[0]);
    if (accountEmail) setEmail(accountEmail);
  }, []);

  useEffect(() => {
    if (!authUser || !profileReady) return;
    if (hydratedProfileUid.current !== authUser.uid) {
      hydrateProfileForm(profile, authUser.email);
      hydratedProfileUid.current = authUser.uid;
    }
  }, [authUser, hydrateProfileForm, profile, profileReady]);

  const avatarClaimOwnerNames = useMemo(() => {
    const namesByUid = new Map(rawPlayers.map((player) => [player.id, player.name]));
    if (profile) namesByUid.set(profile.uid, profile.name);
    return Object.fromEntries(
      avatarClaims.flatMap((claim) => {
        const ownerName = namesByUid.get(claim.uid);
        return ownerName ? [[claim.presetId, ownerName]] : [];
      }),
    ) as Record<string, string>;
  }, [avatarClaims, profile, rawPlayers]);

  useEffect(() => {
    if (!authUser || !profile?.isProfileCompleted || isTestAccountUser) return;
    const preset = avatarPresetFromUrl(profile.avatarUrl);
    if (!preset) return;
    const key = `${profile.uid}:${preset.id}`;
    if (ensuredAvatarClaimKey.current === key) return;
    ensuredAvatarClaimKey.current = key;

    repositories.profiles
      .ensureAvatarClaim(profile)
      .then((result) => {
        if (result === 'occupied-by-other') {
          const ownerName = avatarClaimOwnerNames[preset.id];
          const warning = `${avatarOccupiedMessage(preset, ownerName)} Il tuo profilo resta attivo: cambia avatar dal Profilo per risolvere.`;
          setAvatarClaimWarning(warning);
          triggerToast(warning);
        } else {
          setAvatarClaimWarning(null);
        }
      })
      .catch((error) => {
        // Non bloccante: il profilo esistente resta utilizzabile anche
        // se la migrazione del claim non riesce al primo avvio.
        console.error('ensureAvatarClaim failed', error);
        setAvatarClaimWarning(
          `Non sono riuscito a riservare l’avatar ${preset.label}. Riproveremo al prossimo accesso.`,
        );
      });
    // ensuredAvatarClaimKey evita nuovi tentativi a ogni aggiornamento
    // realtime: migrazione una volta per utente/avatar.
  }, [authUser, avatarClaimOwnerNames, isTestAccountUser, profile, triggerToast]);

  const screenMode: ScreenMode =
    !authReady || !authUser
      ? 'auth'
      : isSuspended
        ? 'suspended'
        : !profileReady || !profile?.isProfileCompleted || isEditingProfile
        ? 'onboarding'
        : requestedScreenMode === 'auth' ||
            requestedScreenMode === 'onboarding' ||
            (requestedScreenMode === 'createMatch' && isTestAccountUser) ||
            (requestedScreenMode === 'admin' && !isAdminUser)
          ? 'app'
          : requestedScreenMode;

  const friends = useMemo(
    () =>
      withPlayerHistories(rawPlayers, matches).filter(
        (player) => !isTestAccountProfile(player),
      ),
    [matches, rawPlayers],
  );
  const currentPlayer = useMemo(
    () => friends.find((player) => player.id === authUser?.uid) ?? null,
    [authUser?.uid, friends],
  );

  const isAdmin = isAdminUser;
  const isVideoEditor = canEditYoutubeLinks(authUser?.email);
  const sortedMatches = useMemo(() => sortMatchesDescending(matches), [matches]);
  const scheduledMatches = useMemo(
    () => matches.filter((match) => match.status === 'scheduled'),
    [matches],
  );
  // Home: sempre la partita più vicina (in corso prima, poi la
  // prossima futura più vicina); RSVP e WhatsApp Innaro la seguono.
  const upcomingMatch = useMemo(
    () => getNearestMatch(matches, now),
    [matches, now],
  );
  const openVotingMatches = useMemo(
    () => getOpenVotingMatches(matches, now),
    [matches, now],
  );
  const votingMatch = useMemo(
    () =>
      openVotingMatches[0] ??
      sortedMatches.find((match) => match.status === 'voting') ??
      null,
    [openVotingMatches, sortedMatches],
  );
  const latestCompletedMatch = useMemo(
    () => sortedMatches.find((match) => match.status === 'completed') ?? null,
    [sortedMatches],
  );
  const selectedMatch = useMemo(
    () => matches.find((match) => match.id === selectedMatchId) ?? null,
    [matches, selectedMatchId],
  );
  useEffect(() => {
    if (
      deepLinkHandled.current ||
      !authUser ||
      !profile?.isProfileCompleted ||
      !matchesLoaded ||
      !initialDeepLink.current
    ) {
      return;
    }
    deepLinkHandled.current = true;
    const view = initialDeepLink.current;
    queueMicrotask(() => {
    if (view === 'polls' || view === 'home') {
      setScreenMode('app');
      setActiveTab('home');
    } else if (view === 'matches') {
      const target = matches.find((match) => match.id === initialDeepLinkMatchId.current);
      if (target) {
        setSelectedMatchId(target.id);
        setActiveTab('matches');
        setScreenMode('matchDetail');
      } else {
        setScreenMode('app');
        setActiveTab('matches');
      }
    } else if (view === 'pagelle') {
      const target =
        matches.find((match) => match.id === initialDeepLinkMatchId.current) ??
        latestCompletedMatch;
      if (target) {
        setSelectedMatchId(target.id);
        setActiveTab('matches');
        setScreenMode('matchDetail');
      } else {
        setScreenMode('app');
        setActiveTab('matches');
      }
    } else if (view === 'voting') {
      const target = matches.find((match) => match.id === initialDeepLinkMatchId.current);
      if (target) {
        setSelectedMatchId(target.id);
        setActiveTab('matches');
        setScreenMode('matchDetail');
      } else {
        // Senza id specifico la push porta alla card Pagelle aperte in Home.
        setScreenMode('app');
        setActiveTab('home');
      }
    } else if (view === 'profile') {
      setScreenMode('app');
      setActiveTab('profile');
    }
      window.history.replaceState(null, '', window.location.pathname);
    });
  }, [authUser, latestCompletedMatch, matches, matchesLoaded, profile?.isProfileCompleted, triggerToast, votingMatch]);

  const resultCandidate = useMemo(
    () =>
      sortMatchesDescending(
        scheduledMatches.filter((match) => getDerivedMatchState(match, now).isEnded),
      )[0] ??
      upcomingMatch ??
      null,
    [now, scheduledMatches, upcomingMatch],
  );
  const resultMatch = useMemo(
    () => matches.find((match) => match.id === selectedResultMatchId) ?? resultCandidate,
    [matches, resultCandidate, selectedResultMatchId],
  );

  const votingMatchId = votingMatch?.id;
  const selectedMatchVotesId =
    selectedMatch && selectedMatch.status !== 'scheduled' ? selectedMatch.id : undefined;
  const selectedMatchAwardReveal = Boolean(selectedMatch && isEffectivelyCompleted(selectedMatch, now));
  useEffect(() => {
    const matchIds = [...new Set([votingMatchId, selectedMatchVotesId].filter(Boolean))] as string[];
    if (matchIds.length === 0) return undefined;
    const unsubscribes = matchIds.flatMap((matchId) => [
      repositories.matches.observeMatchVotes(
        matchId,
        (votes) => setRawVotesByMatchId((current) => ({ ...current, [matchId]: votes })),
        (error) => setDataError(error.message),
      ),
      repositories.matches.observeMatchAwardVotes(
        matchId,
        matchId === selectedMatch?.id && selectedMatchAwardReveal,
        (votes) => setRawAwardVotesByMatchId((current) => ({ ...current, [matchId]: votes })),
        (error) => setDataError(error.message),
      ),
    ]);
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [selectedMatch?.id, selectedMatchAwardReveal, selectedMatchVotesId, votingMatchId]);
  const votingVotes = votingMatchId ? (votesByMatchId[votingMatchId] ?? EMPTY_VOTES) : EMPTY_VOTES;
  const selectedMatchVotes = selectedMatch
    ? (votesByMatchId[selectedMatch.id] ?? EMPTY_VOTES)
    : EMPTY_VOTES;
  const selectedMatchAwardVotes = selectedMatch
    ? (awardVotesByMatchId[selectedMatch.id] ?? EMPTY_AWARD_VOTES)
    : EMPTY_AWARD_VOTES;
  const selectedMatchDraftAwardChoices: AwardChoices =
    draftAwardChoices && selectedMatch && draftAwardChoices.matchId === selectedMatch.id
      ? draftAwardChoices.choices
      : (selectedMatchAwardVotes.find((vote) => vote.voterUid === authUser?.uid)?.choices ?? {});
  const setSelectedMatchDraftAwardChoices = useCallback((choices: AwardChoices) => {
    if (selectedMatch) setDraftAwardChoices({ matchId: selectedMatch.id, choices });
  }, [selectedMatch]);

  const votingPlayerIds = useMemo(
    () => (votingMatch ? getPlayedPlayerIds(votingMatch) : []),
    [votingMatch],
  );
  const canVote =
    !isTestAccountUser &&
    canVoteInMatch(votingMatch ?? { attendance: { in: [], maybe: [], out: [] } }, authUser?.uid);
  const votingTargets = useMemo(
    () => (votingMatch ? getVotingTargets(votingMatch, friends, authUser?.uid) : []),
    [authUser?.uid, friends, votingMatch],
  );

  const selectedMatchPlayerIds = useMemo(
    () => (selectedMatch ? getPlayedPlayerIds(selectedMatch) : []),
    [selectedMatch],
  );
  const selectedMatchCanVote = Boolean(
    selectedMatch &&
      !isTestAccountUser &&
      isVotingOpen(selectedMatch, now) &&
      canVoteInMatch(selectedMatch, authUser?.uid),
  );
  const selectedMatchVotingTargets = useMemo(
    () =>
      selectedMatch && selectedMatch.status === 'voting'
        ? getVotingTargets(selectedMatch, friends, authUser?.uid)
        : [],
    [authUser?.uid, friends, selectedMatch],
  );

  const draftVotesFor = useCallback(
    (matchId: string | undefined, targets: typeof votingTargets) => {
      const overrides =
        draftVoteOverrides && draftVoteOverrides.matchId === matchId ? draftVoteOverrides.votes : {};
      return Object.fromEntries(targets.map((player) => [player.id, overrides[player.id] ?? DEFAULT_VOTE]));
    },
    [draftVoteOverrides],
  );
  const draftVotes = useMemo(
    () => draftVotesFor(votingMatchId, votingTargets),
    [draftVotesFor, votingMatchId, votingTargets],
  );
  const selectedMatchDraftVotes = useMemo(
    () => draftVotesFor(selectedMatch?.id, selectedMatchVotingTargets),
    [draftVotesFor, selectedMatch?.id, selectedMatchVotingTargets],
  );
  const setDraftVotes = useCallback(
    (votes: Record<string, number>) => {
      if (votingMatchId) setDraftVoteOverrides({ matchId: votingMatchId, votes });
    },
    [votingMatchId],
  );
  const setSelectedMatchDraftVotes = useCallback(
    (votes: Record<string, number>) => {
      if (selectedMatch) setDraftVoteOverrides({ matchId: selectedMatch.id, votes });
    },
    [selectedMatch],
  );

  const submittedVoterIds = useMemo(
    () =>
      new Set([
        ...(votingMatch?.votedPlayerIds ?? []),
        ...votingVotes.map((vote) => vote.voterUid),
      ]),
    [votingMatch?.votedPlayerIds, votingVotes],
  );
  const hasVotedLastMatch = Boolean(
    authUser && canVote && submittedVoterIds.has(authUser.uid),
  );
  const votingProgress = {
    submitted: votingPlayerIds.filter((id) => submittedVoterIds.has(id)).length,
    total: votingPlayerIds.length,
  };
  const selectedMatchSubmittedVoterIds = useMemo(
    () =>
      new Set([
        ...(selectedMatch?.votedPlayerIds ?? []),
        ...selectedMatchVotes.map((vote) => vote.voterUid),
      ]),
    [selectedMatch?.votedPlayerIds, selectedMatchVotes],
  );
  const selectedMatchHasVoted = Boolean(
    authUser && selectedMatchSubmittedVoterIds.has(authUser.uid),
  );
  const selectedMatchVotingProgress = {
    submitted: selectedMatchPlayerIds.filter((id) => selectedMatchSubmittedVoterIds.has(id)).length,
    total: selectedMatchPlayerIds.length,
  };

  const myRsvp: RsvpStatus | null = useMemo(() => {
    if (!upcomingMatch || !authUser) return null;
    if (upcomingMatch.attendance.in.includes(authUser.uid)) return 'in';
    if (upcomingMatch.attendance.maybe.includes(authUser.uid)) return 'maybe';
    if (upcomingMatch.attendance.out.includes(authUser.uid)) return 'out';
    return null;
  }, [authUser, upcomingMatch]);
  const guestCount = upcomingMatch?.guestCount ?? 0;
  const coreConfirmed = upcomingMatch?.attendance.in.length ?? 0;
  const memberCapacity = upcomingMatch
    ? getMemberCapacity(upcomingMatch.mode, upcomingMatch.guestCount)
    : 10;
  const selectedPlayerIds = useMemo(
    () => (upcomingMatch ? getSelectedPlayerIds(upcomingMatch) : []),
    [upcomingMatch],
  );
  const waitlistPlayerIds = useMemo(
    () => (upcomingMatch ? getWaitlistPlayerIds(upcomingMatch) : []),
    [upcomingMatch],
  );
  const mySelectionStatus =
    upcomingMatch && authUser
      ? getSelectionStatus(upcomingMatch, authUser.uid)
      : { kind: 'not-confirmed' as const };
  const maxPlayersMatch = upcomingMatch?.mode === '8v8' ? 8 : 10;
  const totalReadyMatch =
    upcomingMatch?.mode === '5v5'
      ? selectedPlayerIds.length + guestCount
      : selectedPlayerIds.length;

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      await repositories.auth.signIn(email, password);
      setPassword('');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Accesso non riuscito.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setAuthError('Inserisci prima la tua email, poi richiedi il reset.');
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      await repositories.auth.sendPasswordReset(email);
      triggerToast('Se l’email è registrata, riceverai il link per reimpostare la password.');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Reset non riuscito.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await repositories.auth.signOut();
      setPassword('');
      setActiveTab('home');
      triggerToast('Sei uscito da Brotherhood.');
    } catch {
      triggerToast('Uscita non riuscita. Riprova.');
    }
  };

  const handleToggleFavoriteRole = (role: Role) => {
    setFavoriteRoles((prev) =>
      prev.includes(role) ? prev.filter((item) => item !== role) : [...prev, role],
    );
  };

  const buildProfile = useCallback(
    (overrides: Partial<UserProfile> = {}): UserProfile | null => {
      if (!authUser) return null;
      return {
        uid: authUser.uid,
        name: playerName.trim(),
        email: authUser.email,
        groupId: ACTIVE_GROUP_ID,
        jerseyNumber: Number(jerseyNumber),
        favoriteRoles,
        avatarUrl: avatarPreview ?? '',
        avatarGradient,
        isProfileCompleted: true,
        ...overrides,
        ...(isTestAccountEmail(authUser.email)
          ? { avatarUrl: '', isFixedGoalkeeper: false, isTestAccount: true }
          : {}),
      };
    },
    [authUser, avatarGradient, avatarPreview, favoriteRoles, jerseyNumber, playerName],
  );

  const saveProfilePatch = async (
    overrides: Partial<UserProfile>,
    successMessage: string,
  ): Promise<boolean> => {
    if (!profile?.isProfileCompleted) return false;
    const nextProfile = buildProfile(overrides);
    if (!nextProfile) return false;
    try {
      await repositories.profiles.saveProfile(nextProfile);
      setAvatarClaimWarning(null);
      triggerToast(successMessage);
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Salvataggio non riuscito. Controlla la connessione e riprova.',
      );
      return false;
    }
  };

  const restoreAvatarFormFromProfile = () => {
    if (!profile) return;
    setAvatarPreview(profile.avatarUrl || null);
    setAvatarPresetId(avatarPresetFromUrl(profile.avatarUrl)?.id ?? null);
    setAvatarGradient(profile.avatarGradient || AVATAR_GRADIENTS[0]);
  };

  const handleSelectAvatarPreset = (preset: AvatarPreset) => {
    if (isTestAccountUser) {
      triggerToast('Account test: resta con avatar iniziale, senza avatar campione.');
      return;
    }
    if (
      authUser &&
      getAvatarClaimStatus(avatarClaims, preset.id, authUser.uid).kind === 'occupied'
    ) {
      triggerToast(avatarOccupiedMessage(preset, avatarClaimOwnerNames[preset.id]));
      return;
    }
    setAvatarPresetId(preset.id);
    setAvatarPreview(preset.src);
    if (profile?.isProfileCompleted && !isEditingProfile) {
      void saveProfilePatch({ avatarUrl: preset.src }, `Avatar ${preset.label} salvato!`).then(
        (saved) => {
          if (!saved) restoreAvatarFormFromProfile();
        },
      );
    } else {
      triggerToast(`Avatar ${preset.label} selezionato!`);
    }
  };

  const handleSelectAvatarGradient = (gradient: string) => {
    setAvatarPresetId(null);
    setAvatarPreview(null);
    setAvatarGradient(gradient);
    if (profile?.isProfileCompleted && !isEditingProfile) {
      void saveProfilePatch(
        { avatarUrl: '', avatarGradient: gradient },
        'Colore avatar salvato!',
      ).then((saved) => {
        if (!saved) restoreAvatarFormFromProfile();
      });
    }
  };

  const openProfileEditor = () => {
    if (profile) hydrateProfileForm(profile, authUser?.email ?? '');
    setIsEditingProfile(true);
    setScreenMode('onboarding');
  };

  const cancelProfileEditor = () => {
    if (profile) hydrateProfileForm(profile, authUser?.email ?? '');
    setIsEditingProfile(false);
    setScreenMode('app');
    setActiveTab('profile');
  };

  const handleCompleteOnboarding = async (event: FormEvent) => {
    event.preventDefault();
    const number = Number(jerseyNumber);
    if (!playerName.trim()) {
      triggerToast('Inserisci il tuo nome o nickname.');
      return;
    }
    if (!Number.isInteger(number) || number < 1 || number > 99) {
      triggerToast('Il numero di maglia deve essere tra 1 e 99.');
      return;
    }
    if (favoriteRoles.length === 0) {
      triggerToast('Scegli almeno un ruolo favorito.');
      return;
    }
    const nextProfile = buildProfile();
    if (!nextProfile) return;
    setProfileSaving(true);
    try {
      await repositories.profiles.saveProfile(nextProfile);
      setIsEditingProfile(false);
      setScreenMode('app');
      setActiveTab(isEditingProfile ? 'profile' : 'home');
      setAvatarClaimWarning(null);
      triggerToast(
        isEditingProfile
          ? 'Profilo aggiornato!'
          : `Benvenuto in Brotherhood, #${number} ${playerName.trim()}!`,
      );
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (code === 'avatar-occupied') {
        // Qualcun altro lo ha preso mentre compilavi: libera la scelta
        // locale così puoi selezionarne subito un altro.
        setAvatarPresetId(null);
        setAvatarPreview(null);
      }
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Profilo non salvato. Controlla la connessione e riprova.',
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const handleEnablePush = async () => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    if (!authUser) return;
    setPushLoading(true);
    try {
      const status = await repositories.push.enable(authUser.uid);
      setPushStatus(status);
      if (status === 'subscribed') triggerToast('Notifiche attivate su questo dispositivo!');
      else if (status === 'denied') triggerToast('Notifiche bloccate: riattivale dalle Impostazioni.');
      else if (status === 'needs-install') triggerToast('Aggiungi prima Flegrea Match alla schermata Home.');
      else triggerToast('Notifiche non disponibili su questo dispositivo.');
    } catch (error) {
      const detail =
        error instanceof Error && error.message
          ? error.message.replace(/\s+/g, ' ').trim().slice(0, 160)
          : '';
      triggerToast(
        detail
          ? `Attivazione notifiche non riuscita: ${detail}`
          : 'Attivazione notifiche non riuscita. Riprova.',
      );
      void refreshPushStatus();
    } finally {
      setPushLoading(false);
    }
  };

  const handleDisablePush = async () => {
    if (!authUser) return;
    setPushLoading(true);
    try {
      setPushStatus(await repositories.push.disable(authUser.uid));
      triggerToast('Notifiche disattivate su questo dispositivo.');
    } catch {
      triggerToast('Disattivazione non riuscita. Riprova.');
    } finally {
      setPushLoading(false);
    }
  };

  const handleTestPush = async () => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    setPushLoading(true);
    try {
      await repositories.push.sendTest();
      triggerToast('Notifica di prova inviata.');
    } catch {
      triggerToast('Prova non riuscita: attiva prima le notifiche.');
    } finally {
      setPushLoading(false);
    }
  };

  const notifyPushBestEffort = async (event: PushEventInput): Promise<boolean> => {
    try {
      await repositories.push.notify(event);
      return true;
    } catch {
      return false;
    }
  };

  // Scadenza pagelle: già Conclusa in derivata; primo client che apre
  // persiste la chiusura e invia push dedupe ai giocanti.
  const finalizingExpiredRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted || isSuspended || isTestAccountUser) return;
    const pending = matches.filter((match) => match.votingFinalizationPending);
    for (const match of pending) {
      if (finalizingExpiredRef.current.has(match.id)) continue;
      finalizingExpiredRef.current.add(match.id);
      void repositories.matches
        .finalizeExpiredVoting(match.id)
        .then(async (closedNow) => {
          if (closedNow) {
            await notifyPushBestEffort({ type: 'votingClosed', matchId: match.id });
            triggerToast('Pagelle scadute e finalizzate automaticamente.');
          }
        })
        .catch(() => {
          finalizingExpiredRef.current.delete(match.id);
        });
    }
    // notifyPushBestEffort è stabile nel comportamento (best effort).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUid, isSuspended, isTestAccountUser, matches, profile?.isProfileCompleted, triggerToast]);

  // Tabellino diventato pronto per scadenza 12h senza nuove azioni:
  // primo client non admin avvisa l'admin (dedupe server per versione).
  const tabellinoNotifiedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!authUid || isAdminUser || !profile?.isProfileCompleted || isSuspended || isTestAccountUser) return;
    for (const match of matches) {
      if (match.status !== 'scheduled' || !match.resultEntered) continue;
      if (tabellinoNotifiedRef.current.has(match.id)) continue;
      const phase = getMatchPhase(match, friends, { uid: authUid, isAdmin: false }, now);
      if (phase.kind !== 'readyForVoting') continue;
      tabellinoNotifiedRef.current.add(match.id);
      void notifyPushBestEffort({ type: 'tabellinoReady', matchId: match.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUid, friends, isAdminUser, isSuspended, isTestAccountUser, matches, now, profile?.isProfileCompleted]);

  const handleRsvpChange = async (status: RsvpStatus) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    if (!upcomingMatch || !authUser) return;
    try {
      await repositories.matches.setRsvp(upcomingMatch.id, authUser.uid, status);
      const labels: Record<RsvpStatus, string> = {
        in: 'Presenza confermata: controlla se sei convocato o in lista d’attesa.',
        maybe: 'Segnato in dubbio.',
        out: 'Assenza registrata.',
      };
      triggerToast(labels[status]);
    } catch {
      triggerToast('Presenza non salvata. Riprova.');
    }
  };

  const handleMatchSlotChange = async (
    matchId: string,
    playerId: string,
    slotId: string,
    slotLabel: string,
    playerName?: string,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!authUser) return false;
    setSlotSavingMatchId(matchId);
    try {
      await repositories.matches.setMatchSlot(matchId, playerId, slotId);
      const correctedMatch = matches.find((match) => match.id === matchId);
      if (isAdmin && correctedMatch?.resultEntered) {
        await notifyPushBestEffort({ type: 'matchUpdated', matchId });
      }
      triggerToast(
        playerId === authUser.uid
          ? `Ti sei spostato nello slot ${slotLabel}.`
          : `${playerName ?? 'Giocatore'} spostato nello slot ${slotLabel}.`,
      );
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Spostamento non salvato. Riprova.',
      );
      return false;
    } finally {
      setSlotSavingMatchId(null);
    }
  };

  const handleGuestSlotChange = async (
    matchId: string,
    guestId: string,
    guestIndex: number,
    slotId: string,
    slotLabel: string,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!authUser) return false;
    setSlotSavingMatchId(matchId);
    try {
      await repositories.matches.setGuestSlot(matchId, guestId, slotId);
      const correctedMatch = matches.find((match) => match.id === matchId);
      if (isAdmin && correctedMatch?.resultEntered) {
        await notifyPushBestEffort({ type: 'matchUpdated', matchId });
      }
      triggerToast(`Esterno ${guestIndex} spostato nello slot ${slotLabel}.`);
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Spostamento esterno non salvato. Riprova.',
      );
      return false;
    } finally {
      setSlotSavingMatchId(null);
    }
  };

  const handleApplyBalancedTeams = async (
    matchId: string,
    proposal: BalancedTeamsProposal,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!authUser) return false;
    setSlotSavingMatchId(matchId);
    try {
      await repositories.matches.applyBalancedTeams(matchId, proposal);
      triggerToast('Squadre equilibrate applicate: Bianchi e Neri aggiornati sul campo.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Squadre equilibrate non salvate. Riprova.',
      );
      return false;
    } finally {
      setSlotSavingMatchId(null);
    }
  };

  const handleMatchFormationChange = async (
    matchId: string,
    team: PitchTeam,
    formation: MatchFormation,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!authUser) return false;
    setSlotSavingMatchId(matchId);
    try {
      await repositories.matches.setMatchFormation(matchId, team, formation);
      const correctedMatch = matches.find((match) => match.id === matchId);
      if (isAdmin && correctedMatch?.resultEntered) {
        await notifyPushBestEffort({ type: 'matchUpdated', matchId });
      }
      const teamLabel = team === 'white' ? 'Bianchi' : team === 'black' ? 'Neri' : 'Brotherhood';
      triggerToast(`Modulo ${teamLabel} aggiornato: ${formation}.`);
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Modulo non salvato. Riprova.',
      );
      return false;
    } finally {
      setSlotSavingMatchId(null);
    }
  };

  const handleGuestCountChange = async (matchId: string, nextCount: number) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    try {
      await repositories.matches.setGuestCount(matchId, nextCount);
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Numero esterni non salvato. Riprova.',
      );
    }
  };

  const handleUpdateMatch = async (
    matchId: string,
    input: EditMatchInput,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    const previous = matches.find((match) => match.id === matchId);
    const detailsChanged = Boolean(
      previous &&
        (previous.isoDate !== input.isoDate ||
          previous.time !== input.time ||
          previous.location !== input.location.trim()),
    );
    setMatchSaving(true);
    try {
      await repositories.matches.updateMatchDetails(matchId, input);
      if (detailsChanged) {
        await notifyPushBestEffort({ type: 'matchUpdated', matchId });
      }
      triggerToast('Partita aggiornata: giorno, orario e campo salvati.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Modifica partita non salvata. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleDeleteMatch = async (matchId: string): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!isAdminUser) {
      triggerToast('Solo l’admin Domenico può eliminare una partita.');
      return false;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.deleteMatch(matchId);
      setSelectedMatchId(null);
      setSelectedResultMatchId(null);
      setScreenMode('app');
      setActiveTab('matches');
      triggerToast('Partita eliminata.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Eliminazione non riuscita. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleSaveYoutubeLinks = async (
    matchId: string,
    links: string[],
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.setYoutubeLinks(matchId, links);
      triggerToast('Video YouTube della partita aggiornati.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Video non salvati. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const openMatchDetail = useCallback((matchId: string) => {
    setSelectedMatchId(matchId);
    setActiveTab('matches');
    setScreenMode('matchDetail');
  }, []);

  const closeMatchDetail = useCallback(() => {
    setScreenMode('app');
    setActiveTab('matches');
  }, []);

  const openAdminPanel = useCallback(() => {
    if (!isAdminUser) return;
    setScreenMode('admin');
  }, [isAdminUser]);

  const closeAdminPanel = useCallback(() => {
    setActiveTab('profile');
    setScreenMode('app');
  }, []);

  const handleConfirmAllRatings = async (matchId?: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    const match = matchId
      ? matches.find((item) => item.id === matchId) ?? null
      : votingMatch;
    if (!match || !authUser) return;
    const targets = getVotingTargets(match, friends, authUser.uid);
    if (!canVoteInMatch(match, authUser.uid)) {
      triggerToast('Non hai giocato questa partita, quindi non puoi votare.');
      return;
    }
    if (!isVotingOpen(match, Date.now())) {
      triggerToast('Scadenza pagelle raggiunta: i voti sono chiusi.');
      return;
    }
    if (targets.length === 0) {
      triggerToast('Nessun compagno da votare: la chiusura spetta all’admin.');
      return;
    }
    const votesToSubmit =
      selectedMatch?.id === match.id ? selectedMatchDraftVotes : draftVotes;
    setMatchSaving(true);
    try {
      const { autoClosed } = await repositories.matches.submitVotes(
        match.id,
        authUser.uid,
        votesToSubmit,
      );
      if (autoClosed) {
        await notifyPushBestEffort({ type: 'votingClosed', matchId: match.id });
      }
      setSelectedMatchId(match.id);
      setActiveTab('matches');
      setScreenMode('matchDetail');
      triggerToast(
        autoClosed
          ? 'Tutti hanno votato: pagelle chiuse automaticamente e medie rivelate!'
          : 'Pagelle inviate in segreto. Medie visibili a chiusura.',
      );
    } catch {
      triggerToast('Pagelle non inviate. Controlla la connessione e riprova.');
    } finally {
      setMatchSaving(false);
    }
  };


  const handleSaveAwardVotes = async (matchId: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    if (!authUser) return;
    setMatchSaving(true);
    try {
      await repositories.matches.submitAwardVotes(matchId, authUser.uid, selectedMatchDraftAwardChoices);
      triggerToast('Premi divertenti salvati in segreto. Vincitori a pagelle chiuse.');
    } catch (error) {
      triggerToast(error instanceof Error && error.message ? error.message : 'Premi non salvati. Riprova.');
    } finally {
      setMatchSaving(false);
    }
  };

  const handleCloseVoting = async (matchId?: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    const match = matchId
      ? matches.find((item) => item.id === matchId) ?? null
      : votingMatch;
    if (!match) return;
    if (!isAdmin) {
      triggerToast('Solo l’admin Domenico può chiudere le pagelle.');
      return;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.closeVoting(match.id);
      await notifyPushBestEffort({ type: 'votingClosed', matchId: match.id });
      setSelectedMatchId(match.id);
      setActiveTab('matches');
      setScreenMode('matchDetail');
      triggerToast('Pagelle chiuse e partita conclusa!');
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Chiusura pagelle non riuscita. Riprova.',
      );
    } finally {
      setMatchSaving(false);
    }
  };

  const handleCopyInvite = () => {
    navigator.clipboard?.writeText('BROTHERHOOD').catch(() => {});
    triggerToast('Nome gruppo Brotherhood copiato!');
  };

  const handleCreateMatchSubmit = async (event: FormEvent, initialSetup?: InitialMatchSetup) => {
    if (isTestAccountUser) {
      event.preventDefault();
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    event.preventDefault();
    if (!authUser || !profile) return;
    if (!newMatchDate || !newMatchTime || !newMatchLocation.trim()) {
      triggerToast('Completa data, orario e campo di gioco.');
      return;
    }
    setMatchSaving(true);
    try {
      const matchId = await repositories.matches.createMatch(ACTIVE_GROUP_ID, {
        mode: newMatchMode,
        isoDate: newMatchDate,
        dateLabel: formatMatchDateLabel(newMatchDate),
        time: newMatchTime,
        location: newMatchLocation.trim(),
        pricePerPerson: Number(newMatchPricePerPerson.replace(',', '.')) || undefined,
        createdBy: authUser.uid,
        createdByName: profile.name,
        initialAttendanceIn: initialSetup?.attendanceIn,
        initialGuestCount: initialSetup?.guestCount,
        initialSlotOverrides: initialSetup?.slotOverrides,
        initialGuestSlotOverrides: initialSetup?.guestSlotOverrides,
        initialRoleOverrides: initialSetup?.roleOverrides,
        whiteFormation: initialSetup?.whiteFormation,
        blackFormation: initialSetup?.blackFormation,
        brotherhoodFormation: initialSetup?.brotherhoodFormation,
      });
      const notified = await notifyPushBestEffort({ type: 'newMatch', matchId });
      // Schedule separato: fissata la partita, si chiude (derivata subito;
      // persistenza se creatore/admin, senza push extra).
      for (const poll of polls.filter(
        (item) =>
          (item.kind ?? 'schedule') === 'schedule' &&
          item.status === 'open' &&
          (item.createdBy === authUser.uid || isAdminUser),
      )) {
        await repositories.polls.closePoll(poll.id).catch(() => false);
      }
      setNewMatchLocation(DEFAULT_MATCH_LOCATION);
      setNewMatchPricePerPerson('6');
      setScreenMode('app');
      setActiveTab('home');
      triggerToast(
        notified
          ? `Partita ${newMatchMode} creata!`
          : `Partita ${newMatchMode} creata, ma notifiche non inviate.`,
      );
    } catch {
      triggerToast('Partita non creata. Controlla la connessione e riprova.');
    } finally {
      setMatchSaving(false);
    }
  };

  const openResultEntry = (matchId?: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    const targetId = matchId ?? resultCandidate?.id ?? null;
    const target = matches.find((match) => match.id === targetId) ?? resultCandidate;
    if (!target || !canEnterResult(target, authUser?.uid, authUser?.email)) {
      triggerToast(
        'Solo chi ha creato la partita o l’admin Domenico può segnare il risultato.',
      );
      return;
    }
    setSelectedResultMatchId(target.id);
    setSelectedMatchId(target.id);
    setScreenMode('result');
  };

  const closeResultEntry = () => {
    if (selectedMatchId) {
      setActiveTab('matches');
      setScreenMode('matchDetail');
    } else {
      setScreenMode('app');
    }
  };

  const handleSaveResult = async (result: MatchResultInput): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!resultMatch) return false;
    setMatchSaving(true);
    try {
      const { tabellinoReady, resultEnteredNow } =
        await repositories.matches.saveResult(resultMatch.id, result);
      if (resultEnteredNow) {
        await notifyPushBestEffort({ type: 'resultEntered', matchId: resultMatch.id });
      }
      if (tabellinoReady && !isAdmin) {
        await notifyPushBestEffort({ type: 'tabellinoReady', matchId: resultMatch.id });
      }
      setSelectedResultMatchId(null);
      setSelectedMatchId(resultMatch.id);
      setActiveTab('matches');
      setScreenMode('matchDetail');
      triggerToast(
        'Risultato salvato. Ogni giocante dichiara gol/autogol entro 12 ore; dopo valgono 0 automatico.',
      );
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Risultato non salvato. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleSubmitOwnGoals = async (
    matchId: string,
    goals: number,
    ownGoals: number,
    goalkeeper?: { saves: number; penaltySaves: number },
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!authUser) return false;
    setMatchSaving(true);
    try {
      const { tabellinoReady } = await repositories.matches.submitOwnGoals(matchId, authUser.uid, goals, ownGoals, goalkeeper);
      if (tabellinoReady && !isAdmin) {
        await notifyPushBestEffort({ type: 'tabellinoReady', matchId });
      }
      triggerToast(goalkeeper ? 'Gol, autogol, parate clamorose e rigori parati salvati.' : 'I tuoi gol e autogol sono stati salvati.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Gol/autogol non salvati. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleAdminCorrectGoals = async (
    matchId: string,
    goalsByUser: Record<string, number>,
    guestGoalsByGuest: Record<string, number>,
    ownGoalsByUser: Record<string, number>,
    guestOwnGoalsByGuest: Record<string, number>,
    goalkeeper?: {
      savesByUser: Record<string, number>;
      penaltySavesByUser: Record<string, number>;
    },
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    setMatchSaving(true);
    try {
      if (!isAdmin) {
        triggerToast('Solo l’admin Domenico può correggere i gol di tutti.');
        return false;
      }
      await repositories.matches.adminCorrectGoals(
        matchId,
        goalsByUser,
        guestGoalsByGuest,
        ownGoalsByUser,
        guestOwnGoalsByGuest,
        goalkeeper,
      );
      triggerToast('Gol, autogol e dati portiere corretti dall’admin.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Correzione gol non riuscita. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleCorrectOwnGoals = async (
    matchId: string,
    ownGoalsByUser: Record<string, number>,
    guestOwnGoalsByGuest: Record<string, number>,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.correctOwnGoals(matchId, ownGoalsByUser, guestOwnGoalsByGuest);
      triggerToast('Autogol corretti.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Correzione autogol non riuscita. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleOpenVoting = async (
    matchId: string,
    votingDurationHours: number,
    goalsOverrideReason?: string,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!isAdmin) {
      triggerToast('Solo l’admin Domenico può aprire le pagelle.');
      return false;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.openVoting(matchId, votingDurationHours, goalsOverrideReason);
      const notified = await notifyPushBestEffort({ type: 'votingOpen', matchId });
      setSelectedMatchId(matchId);
      setActiveTab('matches');
      setScreenMode('matchDetail');
      triggerToast(
        notified
          ? 'Pagelle aperte!'
          : 'Pagelle aperte, ma notifiche non inviate.',
      );
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Apertura pagelle non riuscita. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleAdminSetAttendance = async (
    matchId: string,
    playerId: string,
    status: RsvpStatus | 'none',
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!isAdmin) {
      triggerToast('Solo l’admin Domenico può segnare forfait e presenze altrui.');
      return false;
    }
    if (testAccountIds.has(playerId)) {
      triggerToast('FlegreaTester è un account test: non può essere inserito in partita.');
      return false;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.adminSetAttendance(matchId, playerId, status);
      await notifyPushBestEffort({ type: 'matchUpdated', matchId });
      triggerToast(
        status === 'out'
          ? 'Forfait/assenza segnata: lista d’attesa promossa automaticamente.'
          : status === 'in'
            ? 'Membro inserito manualmente: è convocato e può entrare in formazione.'
            : status === 'none'
              ? 'Membro rimosso dai convocati: torna a non aver risposto.'
              : 'Presenza corretta dall’admin.',
      );
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Presenza non corretta. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleAdminAddGuestSubstitute = async (matchId: string): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    const match = matches.find((item) => item.id === matchId);
    if (!isAdmin || !match) {
      triggerToast('Solo l’admin Domenico può aggiungere un esterno sostituto.');
      return false;
    }
    if (match.mode !== '5v5' || match.guestCount >= 5) {
      triggerToast('Esterno sostituto non aggiungibile in questa partita.');
      return false;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.setGuestCount(matchId, match.guestCount + 1);
      await notifyPushBestEffort({ type: 'matchUpdated', matchId });
      triggerToast('Esterno sostituto aggiunto: spostalo nello slot libero dalla formazione.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Esterno non aggiunto. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleAdminExtendVoting = async (
    matchId: string,
    extraHours: number,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!isAdmin) {
      triggerToast('Solo l’admin Domenico può prorogare le pagelle.');
      return false;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.adminExtendVoting(matchId, extraHours);
      await notifyPushBestEffort({ type: 'votingOpen', matchId });
      triggerToast(`Pagelle prorogate di ${extraHours} ore.`);
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Proroga non riuscita. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleAdminDeleteVoterVotes = async (
    matchId: string,
    voterUid: string,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!isAdmin) {
      triggerToast('Solo l’admin Domenico può azzerare i voti di un giocatore.');
      return false;
    }
    setMatchSaving(true);
    try {
      await repositories.matches.adminDeleteVoterVotes(matchId, voterUid);
      await notifyPushBestEffort({ type: 'votingOpen', matchId });
      triggerToast('Voti del giocatore azzerati: può votare di nuovo.');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Azzeramento voti non riuscito. Riprova.',
      );
      return false;
    } finally {
      setMatchSaving(false);
    }
  };

  const handleCreatePoll = async (
    question: string,
    options: Array<{ isoDate: string; time: string; location: string; label?: string }>,
    kind: PollKind = 'schedule',
    linkedMatchId?: string,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!authUser || !profile) return false;
    // Schedule separato: solo senza prossima partita. Doccia/auto
    // collegati alla prossima e scadono al calcio d'inizio.
    if (kind === 'schedule' && upcomingMatch) {
      triggerToast('La prossima partita è già fissata: sondaggio giorno/orario chiuso.');
      return false;
    }
    const effectiveLinkedMatchId =
      kind === 'schedule' ? undefined : (upcomingMatch?.id ?? linkedMatchId);
    if (kind !== 'schedule' && !effectiveLinkedMatchId) {
      triggerToast('Doccia e auto si riferiscono alla prossima partita: crea prima la partita.');
      return false;
    }
    setPollSaving(true);
    try {
      const pollId = await repositories.polls.createPoll(ACTIVE_GROUP_ID, {
        question,
        createdBy: authUser.uid,
        createdByName: profile.name,
        kind,
        linkedMatchId: effectiveLinkedMatchId,
        options,
      });
      await notifyPushBestEffort({ type: 'newPoll', pollId });
      triggerToast('Sondaggio pubblicato in Home!');
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Sondaggio non creato. Controlla la connessione e riprova.',
      );
      return false;
    } finally {
      setPollSaving(false);
    }
  };

  const handleVotePoll = async (pollId: string, optionId: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    if (!authUser) return;
    setPollSaving(true);
    try {
      await repositories.polls.votePoll(pollId, authUser.uid, optionId);
      triggerToast('Voto sondaggio salvato.');
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Voto non salvato. Riprova.',
      );
    } finally {
      setPollSaving(false);
    }
  };

  const handleClosePoll = async (pollId: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    setPollSaving(true);
    try {
      const closedNow = await repositories.polls.closePoll(pollId);
      if (closedNow) await notifyPushBestEffort({ type: 'pollClosed', pollId });
      triggerToast('Sondaggio chiuso.');
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Chiusura sondaggio non riuscita. Riprova.',
      );
    } finally {
      setPollSaving(false);
    }
  };

  const handleDeletePoll = async (pollId: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    setPollSaving(true);
    try {
      await repositories.polls.deletePoll(pollId);
      triggerToast('Sondaggio eliminato.');
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Eliminazione sondaggio non riuscita. Riprova.',
      );
    } finally {
      setPollSaving(false);
    }
  };

  const handleDeleteDuplicatePolls = async (duplicateIds: string[]) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    if (!isAdmin || duplicateIds.length === 0) return;
    setPollSaving(true);
    try {
      for (const pollId of duplicateIds) {
        await repositories.polls.deletePoll(pollId);
      }
      triggerToast(
        duplicateIds.length === 1
          ? 'Sondaggio duplicato eliminato.'
          : `${duplicateIds.length} sondaggi duplicati eliminati.`,
      );
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Eliminazione duplicati non riuscita. Riprova.',
      );
    } finally {
      setPollSaving(false);
    }
  };

  const runCarpoolAction = async (action: () => Promise<void>, success: string) => {
    setPollSaving(true);
    try {
      await action();
      triggerToast(success);
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Operazione auto non riuscita. Riprova.',
      );
    } finally {
      setPollSaving(false);
    }
  };

  const handleSetCarDriver = async (pollId: string, uid: string, available: boolean) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    await runCarpoolAction(
      () => repositories.polls.setCarDriver(pollId, uid, available),
      available ? 'Hai segnalato che prendi la macchina.' : 'Disponibilità auto rimossa.',
    );
  };

  const handleRequestRide = async (pollId: string, driverUid: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    if (!authUser) return;
    await runCarpoolAction(async () => {
      const change = await repositories.polls.requestRide(pollId, authUser.uid, driverUid);
      if (change.changed) {
        await notifyPushBestEffort({
          type: 'rideRequested',
          pollId,
          passengerUid: authUser.uid,
        });
      }
    }, 'Richiesta di passaggio inviata.');
  };

  const handleCancelRideRequest = async (pollId: string, passengerUid: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    await runCarpoolAction(
      () => repositories.polls.cancelRideRequest(pollId, passengerUid),
      'Richiesta di passaggio annullata.',
    );
  };

  const handleRespondRideRequest = async (
    pollId: string,
    passengerUid: string,
    accepted: boolean,
  ) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    await runCarpoolAction(async () => {
      const change = await repositories.polls.respondRideRequest(
        pollId,
        passengerUid,
        accepted,
      );
      if (change.changed) {
        await notifyPushBestEffort({
          type: accepted ? 'rideAccepted' : 'rideRejected',
          pollId,
          passengerUid,
        });
      }
    }, accepted ? 'Passaggio accettato.' : 'Richiesta rifiutata.');
  };

  const handleRequestRideBroadcast = async (pollId: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    if (!authUser) return;
    await runCarpoolAction(async () => {
      const change = await repositories.polls.requestRideBroadcast(pollId, authUser.uid);
      if (change.changed) {
        await notifyPushBestEffort({
          type: 'rideBroadcastRequested',
          pollId,
          passengerUid: authUser.uid,
        });
      }
    }, 'Richiesta di passaggio inviata a tutti i convocati.');
  };

  const handleRespondRideBroadcast = async (
    pollId: string,
    passengerUid: string,
    accepted: boolean,
  ) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    await runCarpoolAction(async () => {
      const change = await repositories.polls.respondRideBroadcast(
        pollId,
        passengerUid,
        accepted,
      );
      if (change.changed) {
        await notifyPushBestEffort({
          type: accepted ? 'rideAccepted' : 'rideRejected',
          pollId,
          passengerUid,
        });
      }
    }, accepted ? 'Ti sei offerto di dare il passaggio.' : 'Richiesta rifiutata.');
  };

  const handleChooseBroadcastDriver = async (pollId: string, driverUid: string) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    if (!authUser) return;
    await runCarpoolAction(async () => {
      const change = await repositories.polls.chooseBroadcastDriver(
        pollId,
        authUser.uid,
        driverUid,
      );
      if (change.changed) {
        await notifyPushBestEffort({
          type: 'rideConfirmed',
          pollId,
          passengerUid: authUser.uid,
        });
      }
    }, 'Passaggio confermato.');
  };

  const openCreateMatchFromPoll = (option: {
    isoDate: string;
    time: string;
    location: string;
  }) => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return;
    }
    setNewMatchDate(option.isoDate);
    setNewMatchTime(option.time);
    const location = option.location.trim() || DEFAULT_MATCH_LOCATION;
    setNewMatchLocation(location);
    if (
      (FIVE_A_SIDE_LOCATIONS as readonly string[]).includes(location) ||
      isKnownFiveASideLocation(location)
    ) {
      setNewMatchMode('5v5');
    }
    const price = defaultPricePerPerson(location);
    setNewMatchPricePerPerson(price ? String(price) : '');
    setScreenMode('createMatch');
    triggerToast('Opzione vincente precompilata: scegli il formato e pubblica la partita.');
  };


  const handleSaveCardRating = async (
    targetUid: string,
    kind: CardRatingKind,
    values: CardRatingValues,
    stars: CardRatingStars,
  ): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (testAccountIds.has(targetUid)) {
      triggerToast('FlegreaTester è un account test e non è valutabile.');
      return false;
    }
    if (!authUser || cardRatingSaveInFlight.current.has(targetUid)) return false;
    const ratingId = cardRatingId(authUser.uid, targetUid);
    const previous = cardRatings.find((rating) => rating.id === ratingId);
    if (sameCardRatingInput(previous, kind, values, stars)) {
      triggerToast('Valutazione già aggiornata.');
      return true;
    }
    // Media aggiornata subito in locale; Firestore conferma in
    // background e il listener realtime resta la fonte di verità.
    const optimistic: CardRating = {
      id: ratingId,
      groupId: ACTIVE_GROUP_ID,
      voterUid: authUser.uid,
      targetUid,
      kind,
      values: { ...values },
      skillStars: stars.skillStars,
      weakFootStars: stars.weakFootStars,
    };
    cardRatingSaveInFlight.current.add(targetUid);
    setCardRatingSaving(true);
    setRawCardRatings((current) => upsertCardRating(current, optimistic));
    try {
      await repositories.cardRatings.saveCardRating({
        groupId: ACTIVE_GROUP_ID,
        voterUid: authUser.uid,
        targetUid,
        kind,
        values,
        stars,
        isExisting: Boolean(previous),
      });
      triggerToast('Valutazione carta salvata. Solo la media dei compagni è visibile.');
      return true;
    } catch (error) {
      setRawCardRatings((current) => {
        const currentOwn = current.find((rating) => rating.id === ratingId);
        // Rollback solo se nel frattempo non è arrivato un valore
        // realtime più recente da un altro dispositivo.
        if (!currentOwn || !sameCardRatingInput(currentOwn, kind, values, stars)) return current;
        return previous ? upsertCardRating(current, previous) : removeCardRating(current, ratingId);
      });
      triggerToast(error instanceof Error ? error.message : 'Valutazione non salvata. Riprova.');
      return false;
    } finally {
      cardRatingSaveInFlight.current.delete(targetUid);
      setCardRatingSaving(cardRatingSaveInFlight.current.size > 0);
    }
  };
  const handleDeleteOwnCardRating = async (targetUid: string): Promise<boolean> => {
    if (isTestAccountUser) {
      triggerToast(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      return false;
    }
    if (!authUser || cardRatingSaveInFlight.current.has(targetUid)) return false;
    const ratingId = cardRatingId(authUser.uid, targetUid);
    const previous = cardRatings.find((rating) => rating.id === ratingId);
    cardRatingSaveInFlight.current.add(targetUid);
    setCardRatingSaving(true);
    if (previous) setRawCardRatings((current) => removeCardRating(current, ratingId));
    try {
      await repositories.cardRatings.deleteOwnCardRating(authUser.uid, targetUid);
      triggerToast('La tua valutazione carta è stata eliminata.');
      return true;
    } catch (error) {
      if (previous) {
        setRawCardRatings((current) => (
          current.some((rating) => rating.id === ratingId) ? current : upsertCardRating(current, previous)
        ));
      }
      triggerToast(error instanceof Error ? error.message : 'Eliminazione non riuscita. Riprova.');
      return false;
    } finally {
      cardRatingSaveInFlight.current.delete(targetUid);
      setCardRatingSaving(cardRatingSaveInFlight.current.size > 0);
    }
  };

  const runAdminAction = async (action: () => Promise<void>, success: string): Promise<boolean> => {
    if (!isAdmin) {
      triggerToast('Sezione riservata all’admin Domenico.');
      return false;
    }
    setAdminSaving(true);
    try {
      await action();
      triggerToast(success);
      return true;
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message ? error.message : 'Azione admin non riuscita. Riprova.',
      );
      return false;
    } finally {
      setAdminSaving(false);
    }
  };

  const handleAdminUpdateProfile = (uid: string, patch: AdminProfilePatch) =>
    runAdminAction(
      () => repositories.profiles.adminUpdateProfile(uid, patch),
      'Profilo membro aggiornato.',
    );
  const handleAdminFreeAvatar = (uid: string) =>
    runAdminAction(() => repositories.profiles.adminFreeAvatar(uid), 'Avatar campione liberato.');
  const handleAdminSetSuspended = (uid: string, suspended: boolean) =>
    runAdminAction(
      () => repositories.profiles.adminSetSuspended(uid, suspended),
      suspended ? 'Membro sospeso: accesso all’app bloccato.' : 'Membro riattivato.',
    );
  const handleAdminSetFixedGoalkeeper = (uid: string, enabled: boolean) =>
    runAdminAction(
      () => repositories.profiles.adminSetFixedGoalkeeper(uid, enabled),
      enabled ? 'Portiere fisso aggiunto.' : 'Portiere fisso rimosso.',
    );
  const handleAdminResetCardRatings = (
    filter: { targetUid?: string; voterUid?: string },
    label: string,
  ) =>
    runAdminAction(async () => {
      const count = await repositories.cardRatings.adminResetCardRatings(filter);
      triggerToast(`${count} valutazioni carta azzerate (${label}).`);
    }, 'Valutazioni carta azzerate.');
  const handleAdminDeleteMember = (uid: string, name: string) =>
    runAdminAction(async () => {
      const summary = await repositories.profiles.adminDeleteMember(uid);
      triggerToast(
        `${name} eliminato dall’app: avatar ${summary.avatarClaims}, valutazioni carta ${summary.cardRatings}, push ${summary.pushSubscriptions}, partite future ${summary.futureMatches}, sondaggi aperti ${summary.openPolls}, simulazioni ${summary.simulationResults}, stanze online ${summary.simulationRooms}, tornei ${summary.simulationTournaments}. Elimina ora anche l’account in Firebase Console → Authentication.`,
      );
    }, 'Membro eliminato dall’app.');
  const handleAdminSendPasswordReset = (emailAddress: string) =>
    runAdminAction(
      () => repositories.auth.sendPasswordReset(emailAddress),
      'Email di reset password inviata al membro.',
    );
  const handleAdminUpdateMatchFormat = (matchId: string, mode: MatchMode) =>
    runAdminAction(async () => {
      await repositories.matches.adminUpdateMatchFormat(matchId, mode);
      await notifyPushBestEffort({ type: 'matchUpdated', matchId });
    }, `Formato partita cambiato in ${mode}.`);
  const handleAdminCorrectMatch = (matchId: string, input: AdminMatchCorrectionInput) =>
    runAdminAction(async () => {
      const wasCompleted =
        matches.find((match) => match.id === matchId)?.status === 'completed';
      await repositories.matches.adminCorrectMatch(matchId, input);
      if (wasCompleted) {
        await notifyPushBestEffort({ type: 'votingClosed', matchId });
      }
    }, 'Partita corretta dall’admin.');
  const handleAdminReopenVoting = (matchId: string, hours: number) =>
    runAdminAction(async () => {
      await repositories.matches.adminReopenVoting(matchId, hours);
      await notifyPushBestEffort({ type: 'votingOpen', matchId });
    }, 'Pagelle riaperte in segreto.');
  const handleAdminResetVotes = (matchId: string, hours: number) =>
    runAdminAction(async () => {
      await repositories.matches.adminResetVotes(matchId, hours);
      await notifyPushBestEffort({ type: 'votingOpen', matchId });
    }, 'Voti azzerati e pagelle riaperte.');
  const handleSaveSimulationResult = useCallback(
    async (result: Omit<StoredSimulationResult, 'id' | 'createdAtMs'>) =>
      repositories.simulations.saveSimulationResult(result),
    [],
  );
  const handleResetSimulationStats = useCallback(async () => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
    if (!isAdminUser) {
      throw new Error('Solo Domenico admin può resettare le statistiche simulatore.');
    }
    return repositories.simulations.resetSimulationStats(ACTIVE_GROUP_ID);
  }, [isAdminUser, isTestAccountUser]);
  const openSimulator = useCallback((mode: 'solo' | 'online' | 'tournament' = 'solo') => {
    setSimulatorLaunchMode(mode);
    setScreenMode('simulator');
  }, []);
  const handleCreateSimulationRoom = useCallback(
    async (poolPlayers: SimulatorPlayer[]) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.createSimulationRoom({
        groupId: ACTIVE_GROUP_ID,
        hostUid: authUid,
        poolPlayers,
      });
    },
    [authUid, isTestAccountUser],
  );
  const handleJoinSimulationRoom = useCallback(
    async (roomId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.joinSimulationRoom(roomId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleSetSimulationRoomReady = useCallback(
    async (roomId: string, ready: boolean) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.setSimulationRoomReady(roomId, authUid, ready);
    },
    [authUid, isTestAccountUser],
  );
  const handlePickSimulationRoomPlayer = useCallback(
    async (roomId: string, playerId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.pickSimulationRoomPlayer(roomId, authUid, playerId);
    },
    [authUid, isTestAccountUser],
  );
  const handleAutoPickSimulationRoomPlayer = useCallback(
    async (roomId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) return false;
      return repositories.simulations.autoPickSimulationRoomPlayer(roomId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleLeaveSimulationRoom = useCallback(
    async (roomId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.leaveSimulationRoom(roomId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleExpireSimulationRoom = useCallback(
    async (roomId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) return false;
      return repositories.simulations.expireSimulationRoom(roomId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleClaimDisconnectedSimulationRoom = useCallback(
    async (roomId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.claimDisconnectedSimulationRoom(roomId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleSubmitSimulationRoomDecision = useCallback(
    async (
      roomId: string,
      input: { momentId: string; choiceId: InteractiveChoiceId; playerId?: string; auto?: boolean },
    ) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) return false;
      return repositories.simulations.submitSimulationRoomDecision(roomId, authUid, input);
    },
    [authUid, isTestAccountUser],
  );
  const handleSubmitPenaltyShootoutDecision = useCallback(
    async (
      roomId: string,
      input: {
        choiceId: InteractiveChoiceId;
        playerId?: string;
        auto?: boolean;
        role?: 'shooter' | 'keeper';
      },
    ) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) return false;
      return repositories.simulations.submitPenaltyShootoutDecision(roomId, authUid, input);
    },
    [authUid, isTestAccountUser],
  );
  const handleFinalizeSimulationRoom = useCallback(
    async (roomId: string, result: Omit<StoredSimulationResult, 'id' | 'createdAtMs'>) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.finalizeSimulationRoom(roomId, authUid, result);
    },
    [authUid, isTestAccountUser],
  );
  const handleRequestSimulationRoomRematch = useCallback(
    async (roomId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.requestSimulationRoomRematch(roomId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleCreateSimulationTournament = useCallback(
    async (poolPlayers: SimulatorPlayer[]) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.createSimulationTournament({
        groupId: ACTIVE_GROUP_ID,
        hostUid: authUid,
        poolPlayers,
      });
    },
    [authUid, isTestAccountUser],
  );
  const handleJoinSimulationTournament = useCallback(
    async (tournamentId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.joinSimulationTournament(tournamentId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleLeaveSimulationTournament = useCallback(
    async (tournamentId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.leaveSimulationTournament(tournamentId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleStartSimulationTournament = useCallback(
    async (tournamentId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.startSimulationTournament(tournamentId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleOpenSimulationTournamentMatch = useCallback(
    async (tournamentId: string, matchId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) throw new Error('Sessione scaduta: accedi di nuovo.');
      return repositories.simulations.openSimulationTournamentMatch(
        tournamentId,
        matchId,
        authUid,
      );
    },
    [authUid, isTestAccountUser],
  );
  const handleSyncSimulationTournamentMatch = useCallback(
    async (tournamentId: string, matchId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) return false;
      return repositories.simulations.syncSimulationTournamentMatch(
        tournamentId,
        matchId,
        authUid,
      );
    },
    [authUid, isTestAccountUser],
  );
  const handleExpireSimulationTournament = useCallback(
    async (tournamentId: string) => {
      if (isTestAccountUser) throw new Error(TEST_ACCOUNT_READ_ONLY_MESSAGE);
      if (!authUid) return false;
      return repositories.simulations.expireSimulationTournament(tournamentId, authUid);
    },
    [authUid, isTestAccountUser],
  );
  const handleAdminExportBackup = async () => {
    if (!isAdmin) {
      triggerToast('Solo l’admin Domenico può scaricare il backup dati.');
      return null;
    }
    setAdminSaving(true);
    try {
      return await repositories.backup.exportGroupBackup(ACTIVE_GROUP_ID);
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Backup non riuscito. Controlla la connessione e riprova.',
      );
      return null;
    } finally {
      setAdminSaving(false);
    }
  };

  const rankedFriends = useMemo(
    () => rankPlayers(friends, sortBy, matches, cardRatings),
    [friends, sortBy, matches, cardRatings],
  );
  const playerInsightsById = useMemo(
    () =>
      Object.fromEntries(
        friends.map((player) => [player.id, computePlayerInsights(player.id, matches, friends)]),
      ) as Record<string, PlayerInsights>,
    [friends, matches],
  );
  const myInsights = authUser ? playerInsightsById[authUser.uid] : undefined;
  const myStats = useMemo(
    () =>
      currentPlayer
        ? computePlayerStats(currentPlayer, matches, friends)
        : { presenze: 0, gol: 0, autogol: 0, mediaVoto: 0, mediaFantavoto: 0, mvpCount: 0, goalkeeper: null, matches: [] },
    [currentPlayer, friends, matches],
  );
  const selectedPlayer = useMemo(
    () => rankedFriends.find((player) => player.id === selectedPlayerId) ?? null,
    [rankedFriends, selectedPlayerId],
  );

  return {
    screenMode,
    setScreenMode,
    activeTab,
    setActiveTab,
    authReady,
    profileReady,
    authUser,
    profile,
    currentPlayer,
    isAdmin,
    isTestAccountUser,
    isSuspended,
    allProfiles,
    adminSaving,
    isVideoEditor,
    dataError,
    isEditingProfile,
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    authLoading,
    authError,
    playerName,
    setPlayerName,
    jerseyNumber,
    setJerseyNumber,
    favoriteRoles,
    avatarPreview,
    avatarPresetId,
    avatarGradient,
    avatarClaims,
    avatarClaimOwnerNames,
    avatarClaimWarning:
      profile && avatarPresetFromUrl(profile.avatarUrl) ? avatarClaimWarning : null,
    profileSaving,
    friends,
    cardRatings,
    cardRatingsLoaded,
    cardRatingsError,
    retryCardRatings: () => setCardRatingsRetryKey((key) => key + 1),
    cardRatingSaving,
    simulationResults,
    handleResetSimulationStats,
    simulationRooms,
    simulationTournaments,
    simulatorLaunchMode,
    openSimulator,
    handleSaveSimulationResult,
    handleCreateSimulationRoom,
    handleJoinSimulationRoom,
    handleSetSimulationRoomReady,
    handlePickSimulationRoomPlayer,
    handleAutoPickSimulationRoomPlayer,
    handleLeaveSimulationRoom,
    handleExpireSimulationRoom,
    handleClaimDisconnectedSimulationRoom,
    handleSubmitSimulationRoomDecision,
    handleSubmitPenaltyShootoutDecision,
    handleFinalizeSimulationRoom,
    handleRequestSimulationRoomRematch,
    handleCreateSimulationTournament,
    handleJoinSimulationTournament,
    handleLeaveSimulationTournament,
    handleStartSimulationTournament,
    handleOpenSimulationTournamentMatch,
    handleSyncSimulationTournamentMatch,
    handleExpireSimulationTournament,
    handleSaveCardRating,
    handleDeleteOwnCardRating,
    matches,
    polls,
    carpoolByPollId,
    pollSaving,
    sortedMatches,
    now,
    upcomingMatch,
    votingMatch,
    openVotingMatches,
    resultCandidate,
    resultMatch,
    selectedMatch,
    selectedMatchVotes,
    selectedMatchAwardVotes,
    selectedMatchDraftAwardChoices,
    setSelectedMatchDraftAwardChoices,
    handleSaveAwardVotes,
    selectedMatchCanVote,
    selectedMatchVotingTargets,
    selectedMatchDraftVotes,
    setSelectedMatchDraftVotes,
    selectedMatchHasVoted,
    selectedMatchVotingProgress,
    newMatchMode,
    setNewMatchMode,
    newMatchDate,
    setNewMatchDate,
    newMatchTime,
    setNewMatchTime,
    newMatchLocation,
    setNewMatchLocation,
    newMatchPricePerPerson,
    setNewMatchPricePerPerson,
    matchSaving,
    slotSavingMatchId,
    pushStatus,
    pushLoading,
    myRsvp,
    guestCount,
    toastMessage,
    draftVotes,
    setDraftVotes,
    votingTargets,
    votingPlayerIds,
    canVote,
    votingProgress,
    hasVotedLastMatch,
    sortBy,
    setSortBy,
    selectedPlayerId,
    setSelectedPlayerId,
    triggerToast,
    handleAuthSubmit,
    handlePasswordReset,
    handleSignOut,
    handleToggleFavoriteRole,
    handleSelectAvatarPreset,
    handleSelectAvatarGradient,
    handleCompleteOnboarding,
    openProfileEditor,
    cancelProfileEditor,
    handleRsvpChange,
    handleMatchSlotChange,
    handleGuestSlotChange,
    handleApplyBalancedTeams,
    handleMatchFormationChange,
    handleGuestCountChange,
    handleUpdateMatch,
    handleDeleteMatch,
    handleSaveYoutubeLinks,
    handleConfirmAllRatings,
    handleCloseVoting,
    handleCopyInvite,
    handleEnablePush,
    handleDisablePush,
    handleTestPush,
    handleCreateMatchSubmit,
    handleCreatePoll,
    handleVotePoll,
    handleClosePoll,
    handleDeletePoll,
    handleDeleteDuplicatePolls,
    handleSetCarDriver,
    handleRequestRide,
    handleCancelRideRequest,
    handleRespondRideRequest,
    handleRequestRideBroadcast,
    handleRespondRideBroadcast,
    handleChooseBroadcastDriver,
    openCreateMatchFromPoll,
    openMatchDetail,
    closeMatchDetail,
    openAdminPanel,
    closeAdminPanel,
    openResultEntry,
    closeResultEntry,
    handleSaveResult,
    handleSubmitOwnGoals,
    handleAdminCorrectGoals,
    handleCorrectOwnGoals,
    handleOpenVoting,
    handleAdminSetAttendance,
    handleAdminAddGuestSubstitute,
    handleAdminExtendVoting,
    handleAdminDeleteVoterVotes,
    handleAdminUpdateProfile,
    handleAdminFreeAvatar,
    handleAdminSetSuspended,
    handleAdminSetFixedGoalkeeper,
    handleAdminResetCardRatings,
    handleAdminDeleteMember,
    handleAdminSendPasswordReset,
    handleAdminUpdateMatchFormat,
    handleAdminCorrectMatch,
    handleAdminReopenVoting,
    handleAdminResetVotes,
    handleAdminExportBackup,
    coreConfirmed,
    memberCapacity,
    selectedPlayerIds,
    waitlistPlayerIds,
    mySelectionStatus,
    totalReadyMatch,
    maxPlayersMatch,
    rankedFriends,
    playerInsightsById,
    myInsights,
    myStats,
    selectedPlayer,
  };
}
