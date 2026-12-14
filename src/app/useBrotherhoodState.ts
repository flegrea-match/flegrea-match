import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { INITIAL_CORE_FRIENDS } from '../data/mockFriends';
import type { AvatarPreset } from '../data/avatarPresets';
import { computePlayerStats, mergeMatchVote, rankPlayers } from '../domain/stats';
import type {
  AppTab,
  MatchMode,
  Player,
  Role,
  RsvpStatus,
  ScreenMode,
  StatSortKey,
  UpcomingMatch,
} from '../domain/types';

/**
 * Stato condiviso dell'app (prototipo interattivo).
 *
 * Le feature leggono e aggiornano lo stato solo da qui: nessuna schermata
 * conosce Firebase o la fonte dei dati. Quando i repository reali saranno
 * collegati, le chiamate di rete andranno in questo hook (o in hook
 * dedicati per feature), lasciando invariata la grafica.
 */

export function useBrotherhoodState() {
  // Navigazione: schermate a tutto schermo + tab principale
  const [screenMode, setScreenMode] = useState<ScreenMode>('auth');
  const [activeTab, setActiveTab] = useState<AppTab>('home');

  // Autenticazione (solo login, credenziali create dall'admin)
  const [email, setEmail] = useState('domenico@brotherhood.it');
  const [password, setPassword] = useState('••••••••••');
  const [simulateFirstLogin, setSimulateFirstLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  // Profilo e onboarding primo accesso
  const [playerName, setPlayerName] = useState('Domenico');
  const [jerseyNumber, setJerseyNumber] = useState('10');
  const [favoriteRoles, setFavoriteRoles] = useState<Role[]>(['CEN', 'ATT']);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarPresetId, setAvatarPresetId] = useState<string | null>(null);
  const [avatarGradient, setAvatarGradient] = useState('from-emerald-400 to-teal-600');

  // Giocatori della cerchia (aggiornabili con i nuovi voti)
  const [friends, setFriends] = useState<Player[]>(INITIAL_CORE_FRIENDS);

  // Prossima partita in programma (creabile da qualsiasi membro)
  const [upcomingMatch, setUpcomingMatch] = useState<UpcomingMatch>({
    mode: '5v5',
    dateLabel: 'Giovedì 18 Dicembre',
    time: '21:00',
    location: 'Campetti Via Roma',
    createdBy: 'Domenico',
  });

  // Form creazione nuova partita
  const [newMatchMode, setNewMatchMode] = useState<MatchMode>('5v5');
  const [newMatchDate, setNewMatchDate] = useState('2026-12-22');
  const [newMatchTime, setNewMatchTime] = useState('21:00');
  const [newMatchLocation, setNewMatchLocation] = useState('Campetti Via Roma');

  // Home: presenza, esterni temporanei, toast
  const [myRsvp, setMyRsvp] = useState<RsvpStatus>('in');
  const [guestCount, setGuestCount] = useState(1);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Pagelle post-partita (schermata dedicata)
  const [draftVotes, setDraftVotes] = useState<Record<string, number>>({
    '2': 7.5,
    '3': 7.0,
    '4': 8.0,
    '5': 8.5,
    '6': 7.0,
    '7': 7.5,
  });
  const [hasVotedLastMatch, setHasVotedLastMatch] = useState(false);

  // Tab Partite: switch 5v5 interno / 8v8 esterni
  const [pitchMode, setPitchMode] = useState<MatchMode>('5v5');

  // Tab Classifiche: filtro date (vuoto = intero storico) e ordinamento
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [sortBy, setSortBy] = useState<StatSortKey>('mediaVoto');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);

  const triggerToast = useCallback((message: string) => setToastMessage(message), []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const handleAuthSubmit = (event: FormEvent) => {
    event.preventDefault();
    setAuthLoading(true);
    setTimeout(() => {
      setAuthLoading(false);
      if (simulateFirstLogin) {
        setScreenMode('onboarding');
        triggerToast('Primo accesso rilevato! Completa il tuo profilo.');
      } else {
        setScreenMode('app');
        setActiveTab('home');
        triggerToast(`Bentornato in Brotherhood, ${playerName || 'Dom'}!`);
      }
    }, 500);
  };

  const handleToggleFavoriteRole = (role: Role) => {
    setFavoriteRoles((prev) => {
      if (prev.includes(role)) {
        return prev.length > 1 ? prev.filter((r) => r !== role) : prev;
      }
      return [...prev, role];
    });
  };

  // L'avatar scelto si riflette subito anche nelle liste (Home, Classifiche).
  const syncMyAvatar = (avatarUrl: string | undefined) => {
    setFriends((prev) =>
      prev.map((friend) => (friend.id === '1' ? { ...friend, avatarUrl } : friend)),
    );
  };

  const handleSelectAvatarPreset = (preset: AvatarPreset) => {
    setAvatarPresetId(preset.id);
    setAvatarPreview(preset.src);
    syncMyAvatar(preset.src);
    triggerToast(`Avatar ${preset.label} selezionato!`);
  };

  const handleSelectAvatarGradient = (gradient: string) => {
    setAvatarPresetId(null);
    setAvatarPreview(null);
    setAvatarGradient(gradient);
    syncMyAvatar(undefined);
  };

  const handleAvatarUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      setAvatarPresetId(null);
      setAvatarPreview(result);
      syncMyAvatar(result ?? undefined);
      triggerToast('Foto profilo caricata!');
    };
    reader.readAsDataURL(file);
  };

  const handleCompleteOnboarding = (event: FormEvent) => {
    event.preventDefault();
    setSimulateFirstLogin(false);
    setScreenMode('app');
    setActiveTab('home');
    triggerToast(`Benvenuto in Brotherhood, #${jerseyNumber} ${playerName}!`);
  };

  const handleRsvpChange = (status: RsvpStatus) => {
    setMyRsvp(status);
    const labels: Record<RsvpStatus, string> = {
      in: 'Presenza confermata per giovedì!',
      maybe: 'Segnato in dubbio.',
      out: 'Assenza registrata (valuteremo un esterno).',
    };
    triggerToast(labels[status]);
  };

  // Conferma pagelle: aggiorna il voto dell'ultima partita e le medie
  const handleConfirmAllRatings = () => {
    setFriends((prev) =>
      prev.map((friend) => {
        const vote = draftVotes[friend.id];
        if (!vote) return friend;
        const history = friend.history.map((match, index) => {
          if (index !== 0) return match;
          return { ...match, matchVote: mergeMatchVote(match.matchVote, 7, vote) };
        });
        return { ...friend, history };
      }),
    );
    setHasVotedLastMatch(true);
    setScreenMode('app');
    setActiveTab('home');
    triggerToast('Voti registrati! Medie partita e classifiche aggiornate.');
  };

  const handleCopyInvite = () => {
    navigator.clipboard?.writeText('BROTHERHOOD').catch(() => {});
    triggerToast('Nome gruppo Brotherhood copiato!');
  };

  const handleCreateMatchSubmit = (event: FormEvent) => {
    event.preventDefault();
    let dateLabel = newMatchDate;
    if (newMatchDate) {
      const parsed = new Date(`${newMatchDate}T12:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        const raw = parsed.toLocaleDateString('it-IT', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        });
        dateLabel = raw.charAt(0).toUpperCase() + raw.slice(1);
      }
    }

    setUpcomingMatch({
      mode: newMatchMode,
      dateLabel: dateLabel || 'Prossima Partita',
      time: newMatchTime || '21:00',
      location: newMatchLocation.trim() || 'Campo da definire',
      createdBy: playerName || 'Domenico',
    });
    setPitchMode(newMatchMode);
    setMyRsvp('in');
    setGuestCount(0);
    setScreenMode('app');
    setActiveTab('home');
    triggerToast(`Nuova partita ${newMatchMode} creata da ${playerName || 'Domenico'}!`);
  };

  // Giocatori pronti per la prossima partita
  const coreConfirmed = 7 + (myRsvp === 'in' ? 1 : 0);
  const totalReadyMatch =
    upcomingMatch.mode === '5v5' ? coreConfirmed + guestCount : coreConfirmed;
  const maxPlayersMatch = upcomingMatch.mode === '5v5' ? 10 : 8;

  const rankedFriends = useMemo(
    () => rankPlayers(friends, sortBy, filterStartDate, filterEndDate),
    [friends, sortBy, filterStartDate, filterEndDate],
  );

  const myStats = useMemo(() => {
    const me = friends.find((friend) => friend.id === '1') ?? friends[0];
    return computePlayerStats(me);
  }, [friends]);

  const selectedPlayer = useMemo(
    () => rankedFriends.find((friend) => friend.id === selectedPlayerId) ?? null,
    [rankedFriends, selectedPlayerId],
  );

  return {
    screenMode,
    setScreenMode,
    activeTab,
    setActiveTab,
    email,
    setEmail,
    password,
    setPassword,
    simulateFirstLogin,
    setSimulateFirstLogin,
    showPassword,
    setShowPassword,
    authLoading,
    playerName,
    setPlayerName,
    jerseyNumber,
    setJerseyNumber,
    favoriteRoles,
    avatarPreview,
    setAvatarPreview,
    avatarPresetId,
    avatarGradient,
    setAvatarGradient,
    friends,
    upcomingMatch,
    newMatchMode,
    setNewMatchMode,
    newMatchDate,
    setNewMatchDate,
    newMatchTime,
    setNewMatchTime,
    newMatchLocation,
    setNewMatchLocation,
    myRsvp,
    guestCount,
    setGuestCount,
    toastMessage,
    draftVotes,
    setDraftVotes,
    hasVotedLastMatch,
    pitchMode,
    setPitchMode,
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
    handleToggleFavoriteRole,
    handleAvatarUpload,
    handleSelectAvatarPreset,
    handleSelectAvatarGradient,
    handleCompleteOnboarding,
    handleRsvpChange,
    handleConfirmAllRatings,
    handleCopyInvite,
    handleCreateMatchSubmit,
    coreConfirmed,
    totalReadyMatch,
    maxPlayersMatch,
    rankedFriends,
    myStats,
    selectedPlayer,
  };
}

