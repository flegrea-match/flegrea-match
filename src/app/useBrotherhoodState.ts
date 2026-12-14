import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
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
import { AVATAR_GRADIENTS } from '../domain/constants';
import { formatMatchDateLabel, isAdminEmail } from '../domain/matchManagement';
import { canEditYoutubeLinks } from '../domain/youtubeLinks';
import {
  canVoteInMatch,
  getDerivedMatchState,
  getMatchStartTime,
  getVotingTargets,
  sortMatchesDescending,
} from '../domain/matchState';
import type { PushNotificationType, PushStatus } from '../domain/push';
import {
  getMemberCapacity,
  getPlayedPlayerIds,
  getSelectedPlayerIds,
  getSelectionStatus,
  getWaitlistPlayerIds,
} from '../domain/selection';
import { computePlayerStats, rankPlayers, withPlayerHistories } from '../domain/stats';
import type {
  AppTab,
  AuthUser,
  MatchMode,
  EditMatchInput,
  MatchRecord,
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

function todayIso(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}



async function compressAvatar(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Immagine non valida.'));
      img.src = objectUrl;
    });
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Impossibile elaborare la foto.');
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const sx = (image.naturalWidth - side) / 2;
    const sy = (image.naturalHeight - side) / 2;
    context.drawImage(image, sx, sy, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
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

  const [rawPlayers, setRawPlayers] = useState<Player[]>([]);
  const [avatarClaims, setAvatarClaims] = useState<AvatarClaim[]>([]);
  const [avatarClaimWarning, setAvatarClaimWarning] = useState<string | null>(null);
  const ensuredAvatarClaimKey = useRef<string | null>(null);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [matchesLoaded, setMatchesLoaded] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatus>('unsupported');
  const [pushLoading, setPushLoading] = useState(false);
  const initialDeepLink = useRef<string | null>(
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('view'),
  );
  const deepLinkHandled = useRef(false);
  const [votesByMatchId, setVotesByMatchId] = useState<Record<string, MatchVote[]>>({});

  const [newMatchMode, setNewMatchMode] = useState<MatchMode>('5v5');
  const [newMatchDate, setNewMatchDate] = useState(todayIso());
  const [newMatchTime, setNewMatchTime] = useState('21:00');
  const [newMatchLocation, setNewMatchLocation] = useState('');
  const [matchSaving, setMatchSaving] = useState(false);
  const [slotSavingMatchId, setSlotSavingMatchId] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [draftVoteOverrides, setDraftVoteOverrides] = useState<{
    matchId: string;
    votes: Record<string, number>;
  } | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [selectedResultMatchId, setSelectedResultMatchId] = useState<string | null>(null);

  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [sortBy, setSortBy] = useState<StatSortKey>('mediaVoto');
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
            setAvatarClaims([]);
            setAvatarClaimWarning(null);
            ensuredAvatarClaimKey.current = null;
            setMatches([]);
            setMatchesLoaded(false);
            setPushStatus('unsupported');
            setVotesByMatchId({});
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

  useEffect(() => {
    if (!authUid) return undefined;
    // Giocatori anche in onboarding: servono i nomi dei proprietari
    // degli avatar campione già occupati.
    const unsubscribePlayers = repositories.players.observeGroupPlayers(
      ACTIVE_GROUP_ID,
      (players) => { setRawPlayers(players); },
      (error) => setDataError(`Giocatori: ${error.message}`),
    );
    const unsubscribeAvatarClaims = repositories.profiles.observeAvatarClaims(
      (claims) => { setAvatarClaims(claims); },
      (error) => setDataError(`Avatar: ${error.message}`),
    );
    return () => {
      unsubscribePlayers();
      unsubscribeAvatarClaims();
    };
  }, [authUid]);

  useEffect(() => {
    if (!authUid || !profile?.isProfileCompleted) return undefined;
    return repositories.matches.observeGroupMatches(
      ACTIVE_GROUP_ID,
      (nextMatches) => {
        setMatches(nextMatches);
        setMatchesLoaded(true);
      },
      (error) => setDataError(`Partite: ${error.message}`),
    );
  }, [authUid, profile?.isProfileCompleted]);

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
    setAvatarPreview(nextProfile?.avatarUrl || null);
    setAvatarPresetId(
      AVATAR_PRESETS.find((preset) => preset.src === nextProfile?.avatarUrl)?.id ?? null,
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
    if (!authUser || !profile?.isProfileCompleted) return;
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
  }, [authUser, avatarClaimOwnerNames, profile, triggerToast]);

  const screenMode: ScreenMode =
    !authReady || !authUser
      ? 'auth'
      : !profileReady || !profile?.isProfileCompleted || isEditingProfile
        ? 'onboarding'
        : requestedScreenMode === 'auth' || requestedScreenMode === 'onboarding'
          ? 'app'
          : requestedScreenMode;

  const friends = useMemo(() => withPlayerHistories(rawPlayers, matches), [matches, rawPlayers]);
  const currentPlayer = useMemo(
    () => friends.find((player) => player.id === authUser?.uid) ?? null,
    [authUser?.uid, friends],
  );

  const isAdmin = isAdminEmail(authUser?.email);
  const isVideoEditor = canEditYoutubeLinks(authUser?.email);
  const sortedMatches = useMemo(() => sortMatchesDescending(matches), [matches]);
  const scheduledMatches = useMemo(
    () => matches.filter((match) => match.status === 'scheduled'),
    [matches],
  );
  const upcomingMatch = useMemo(
    () =>
      scheduledMatches
        .filter((match) => !getDerivedMatchState(match, now).isEnded)
        .sort((a, b) => getMatchStartTime(a) - getMatchStartTime(b) || a.id.localeCompare(b.id, 'it'))[0] ??
      null,
    [now, scheduledMatches],
  );
  const votingMatch = useMemo(
    () => sortedMatches.find((match) => match.status === 'voting') ?? null,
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
    if (view === 'matches') {
      setScreenMode('app');
      setActiveTab('matches');
    } else if (view === 'voting') {
      if (votingMatch) {
        setSelectedMatchId(votingMatch.id);
        setActiveTab('matches');
        setScreenMode('matchDetail');
      } else {
        setScreenMode('app');
        setActiveTab('matches');
        triggerToast('Nessuna pagella aperta al momento.');
      }
    } else if (view === 'profile') {
      setScreenMode('app');
      setActiveTab('profile');
    }
      window.history.replaceState(null, '', window.location.pathname);
    });
  }, [authUser, matchesLoaded, profile?.isProfileCompleted, triggerToast, votingMatch]);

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
  useEffect(() => {
    const matchIds = [...new Set([votingMatchId, selectedMatchVotesId].filter(Boolean))] as string[];
    if (matchIds.length === 0) return undefined;
    const unsubscribes = matchIds.map((matchId) =>
      repositories.matches.observeMatchVotes(
        matchId,
        (votes) =>
          setVotesByMatchId((current) => ({ ...current, [matchId]: votes })),
        (error) => setDataError(error.message),
      ),
    );
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [selectedMatchVotesId, votingMatchId]);
  const votingVotes = votingMatchId ? (votesByMatchId[votingMatchId] ?? EMPTY_VOTES) : EMPTY_VOTES;
  const selectedMatchVotes = selectedMatch
    ? (votesByMatchId[selectedMatch.id] ?? EMPTY_VOTES)
    : EMPTY_VOTES;

  const votingPlayerIds = useMemo(
    () => (votingMatch ? getPlayedPlayerIds(votingMatch) : []),
    [votingMatch],
  );
  const canVote = canVoteInMatch(votingMatch ?? { attendance: { in: [], maybe: [], out: [] } }, authUser?.uid);
  const votingTargets = useMemo(
    () => (votingMatch ? getVotingTargets(votingMatch, friends, authUser?.uid) : []),
    [authUser?.uid, friends, votingMatch],
  );

  const selectedMatchPlayerIds = useMemo(
    () => (selectedMatch ? getPlayedPlayerIds(selectedMatch) : []),
    [selectedMatch],
  );
  const selectedMatchCanVote = Boolean(
    selectedMatch && selectedMatch.status === 'voting' && canVoteInMatch(selectedMatch, authUser?.uid),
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
      return Object.fromEntries(targets.map((player) => [player.id, overrides[player.id] ?? 7]));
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
    () => new Set(votingVotes.map((vote) => vote.voterUid)),
    [votingVotes],
  );
  const hasVotedLastMatch = Boolean(
    authUser && canVote && submittedVoterIds.has(authUser.uid),
  );
  const votingProgress = {
    submitted: votingPlayerIds.filter((id) => submittedVoterIds.has(id)).length,
    total: votingPlayerIds.length,
  };
  const selectedMatchSubmittedVoterIds = useMemo(
    () => new Set(selectedMatchVotes.map((vote) => vote.voterUid)),
    [selectedMatchVotes],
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

  const handleAvatarUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressAvatar(file);
      setAvatarPresetId(null);
      setAvatarPreview(dataUrl);
      if (profile?.isProfileCompleted && !isEditingProfile) {
        const saved = await saveProfilePatch({ avatarUrl: dataUrl }, 'Foto profilo salvata!');
        if (!saved) restoreAvatarFormFromProfile();
      } else {
        triggerToast('Foto profilo pronta!');
      }
    } catch {
      triggerToast('Foto non valida o troppo grande. Prova con un’altra immagine.');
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
    if (!authUser) return;
    setPushLoading(true);
    try {
      const status = await repositories.push.enable(authUser.uid);
      setPushStatus(status);
      if (status === 'subscribed') triggerToast('Notifiche attivate su questo dispositivo!');
      else if (status === 'denied') triggerToast('Notifiche bloccate: riattivale dalle Impostazioni.');
      else if (status === 'needs-install') triggerToast('Aggiungi prima Flegrea Match alla schermata Home.');
      else triggerToast('Notifiche non disponibili su questo dispositivo.');
    } catch {
      triggerToast('Attivazione notifiche non riuscita. Riprova.');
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

  const notifyPushBestEffort = async (
    type: PushNotificationType,
    matchId: string,
  ): Promise<boolean> => {
    try {
      await repositories.push.notify(type, matchId);
      return true;
    } catch {
      return false;
    }
  };

  const handleRsvpChange = async (status: RsvpStatus) => {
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
    if (!authUser) return false;
    setSlotSavingMatchId(matchId);
    try {
      await repositories.matches.setMatchSlot(matchId, playerId, slotId);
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
    if (!authUser) return false;
    setSlotSavingMatchId(matchId);
    try {
      await repositories.matches.setGuestSlot(matchId, guestId, slotId);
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

  const handleGuestCountChange = async (matchId: string, nextCount: number) => {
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
    setMatchSaving(true);
    try {
      await repositories.matches.updateMatchDetails(matchId, input);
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

  const handleConfirmAllRatings = async (matchId?: string) => {
    const match = matchId
      ? matches.find((item) => item.id === matchId) ?? null
      : votingMatch;
    if (!match || !authUser) return;
    const targets = getVotingTargets(match, friends, authUser.uid);
    if (!canVoteInMatch(match, authUser.uid)) {
      triggerToast('Non hai giocato questa partita, quindi non puoi votare.');
      return;
    }
    if (targets.length === 0) {
      await handleCloseVoting(match.id);
      return;
    }
    const votesToSubmit =
      selectedMatch?.id === match.id ? selectedMatchDraftVotes : draftVotes;
    setMatchSaving(true);
    try {
      await repositories.matches.submitVotes(match.id, authUser.uid, votesToSubmit);
      setSelectedMatchId(match.id);
      setActiveTab('matches');
      setScreenMode('matchDetail');
      triggerToast('Pagelle inviate! Medie aggiornate.');
    } catch {
      triggerToast('Pagelle non inviate. Controlla la connessione e riprova.');
    } finally {
      setMatchSaving(false);
    }
  };

  const handleCloseVoting = async (matchId?: string) => {
    const match = matchId
      ? matches.find((item) => item.id === matchId) ?? null
      : votingMatch;
    if (!match) return;
    setMatchSaving(true);
    try {
      await repositories.matches.closeVoting(match.id);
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

  const handleCreateMatchSubmit = async (event: FormEvent) => {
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
        createdBy: authUser.uid,
        createdByName: profile.name,
      });
      const notified = await notifyPushBestEffort('newMatch', matchId);
      setNewMatchLocation('');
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
    const targetId = matchId ?? resultCandidate?.id ?? null;
    setSelectedResultMatchId(targetId);
    if (targetId) setSelectedMatchId(targetId);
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

  const handleSaveResult = async (result: MatchResultInput) => {
    if (!resultMatch) return;
    setMatchSaving(true);
    try {
      await repositories.matches.saveResult(resultMatch.id, result);
      const notified = await notifyPushBestEffort('votingOpen', resultMatch.id);
      setSelectedResultMatchId(null);
      setSelectedMatchId(resultMatch.id);
      setActiveTab('matches');
      setScreenMode('matchDetail');
      triggerToast(
        notified
          ? 'Risultato salvato: pagelle aperte!'
          : 'Risultato salvato, ma notifiche pagelle non inviate.',
      );
    } catch (error) {
      triggerToast(
        error instanceof Error && error.message
          ? error.message
          : 'Risultato non salvato. Controlla la connessione e riprova.',
      );
    } finally {
      setMatchSaving(false);
    }
  };

  const rankedFriends = useMemo(
    () => rankPlayers(friends, sortBy, filterStartDate, filterEndDate),
    [friends, sortBy, filterStartDate, filterEndDate],
  );
  const myStats = useMemo(
    () =>
      currentPlayer
        ? computePlayerStats(currentPlayer)
        : { presenze: 0, gol: 0, mediaVoto: 0, matches: [] },
    [currentPlayer],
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
    matches,
    sortedMatches,
    now,
    upcomingMatch,
    votingMatch,
    resultCandidate,
    resultMatch,
    selectedMatch,
    selectedMatchVotes,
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
    filterStartDate,
    setFilterStartDate,
    filterEndDate,
    setFilterEndDate,
    sortBy,
    setSortBy,
    selectedPlayerId,
    setSelectedPlayerId,
    triggerToast,
    handleAuthSubmit,
    handlePasswordReset,
    handleSignOut,
    handleToggleFavoriteRole,
    handleAvatarUpload,
    handleSelectAvatarPreset,
    handleSelectAvatarGradient,
    handleCompleteOnboarding,
    openProfileEditor,
    cancelProfileEditor,
    handleRsvpChange,
    handleMatchSlotChange,
    handleGuestSlotChange,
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
    openMatchDetail,
    closeMatchDetail,
    openResultEntry,
    closeResultEntry,
    handleSaveResult,
    coreConfirmed,
    memberCapacity,
    selectedPlayerIds,
    waitlistPlayerIds,
    mySelectionStatus,
    totalReadyMatch,
    maxPlayersMatch,
    rankedFriends,
    myStats,
    selectedPlayer,
  };
}
