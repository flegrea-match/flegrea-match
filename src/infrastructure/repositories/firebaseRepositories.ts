import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  getDoc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  writeBatch,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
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
import { getDerivedMatchState } from '../../domain/matchState';
import {
  canDeleteMatch,
  canEditMatch,
  canManageMatchOperations,
  canManageVoting,
  canMoveRegisteredPlayer,
  isAdminEmail,
  validateMatchEdit,
} from '../../domain/matchManagement';
import {
  getPitchSlot,
  guestIndexFromId,
  isGuestId,
  isPitchSlotExplicitlyOccupied,
  isPitchSlotId,
  isRole,
  nextGuestSlotOverrides,
  nextRoleOverrides,
  nextSlotOverrides,
  pruneGuestSlotOverrides,
} from '../../domain/matchRoles';
import {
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
  validateCarpoolPollInput,
  validatePollInput,
  validateYesNoPollInput,
} from '../../domain/polls';
import { canRequestRide } from '../../domain/carpool';
import {
  computeFinalMatchVotes,
  submittedVoterIds,
  votingDeadlineFromHours,
} from '../../domain/voting';
import { canEditYoutubeLinks, sanitizeYoutubeLinks } from '../../domain/youtubeLinks';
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
  UserProfile,
} from '../../domain/types';
import { getFirebaseAuth, getFirebaseDb } from '../firebase/client';
import type { Repositories, Unsubscribe } from './ports';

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

function slotRecord(value: unknown, mode: MatchMode): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => isPitchSlotId(mode, entry[1]),
    ),
  );
}

function guestSlotRecord(value: unknown, mode: MatchMode): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] =>
        isGuestId(entry[0]) && isPitchSlotId(mode, entry[1]),
    ),
  );
}

async function currentActor(): Promise<{ uid: string; email: string }> {
  const auth = await getFirebaseAuth();
  const user = auth.currentUser;
  if (!user) throw new Error('Sessione scaduta: accedi di nuovo.');
  return { uid: user.uid, email: user.email ?? '' };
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

function mapProfile(uid: string, data: DocumentData): UserProfile {
  const favoriteRoles = stringArray(data.favoriteRoles).filter((role): role is Role =>
    (ROLES as readonly string[]).includes(role),
  );
  return {
    uid,
    name: stringValue(data.name),
    email: stringValue(data.email),
    groupId: stringValue(data.groupId, 'brotherhood'),
    jerseyNumber: numberValue(data.jerseyNumber),
    favoriteRoles: favoriteRoles.length > 0 ? favoriteRoles : ['CEN'],
    avatarUrl: stringValue(data.avatarUrl),
    avatarGradient: stringValue(data.avatarGradient, AVATAR_GRADIENTS[0]),
    isProfileCompleted: data.isProfileCompleted === true,
    suspended: data.suspended === true,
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
        ? slotRecord(data.slotOverrides, mode)
        : undefined,
    guestSlotOverrides:
      typeof data.guestSlotOverrides === 'object' &&
      data.guestSlotOverrides !== null &&
      !Array.isArray(data.guestSlotOverrides)
        ? guestSlotRecord(data.guestSlotOverrides, mode)
        : undefined,
    guestCount: Math.min(5, Math.max(0, numberValue(data.guestCount))),
    youtubeLinks: sanitizeYoutubeLinks(data.youtubeLinks),
    score: { teamA: numberValue(score.teamA), teamB: numberValue(score.teamB) },
    goalsByUser: numberRecord(data.goalsByUser),
    finalMatchVotes: numberRecord(data.finalMatchVotes),
    votingDeadlineAtMs: timestampMs(data.votingDeadlineAt),
    votedPlayerIds: Array.isArray(data.votedPlayerIds)
      ? stringArray(data.votedPlayerIds)
      : undefined,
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
  if (
    stringValue(data.passengerUid) !== snapshot.id ||
    !driverUid ||
    driverUid === snapshot.id ||
    (status !== 'pending' && status !== 'accepted' && status !== 'rejected')
  ) {
    return null;
  }
  return {
    passengerUid: snapshot.id,
    driverUid,
    status,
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
        const nextPreset = avatarPresetFromUrl(profile.avatarUrl);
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

          const plan = planAvatarClaimChange({
            uid: profile.uid,
            nextAvatarUrl: profile.avatarUrl,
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

          if (nextPreset && nextClaimRef) {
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
              avatarUrl: profile.avatarUrl,
              avatarGradient: profile.avatarGradient,
              isProfileCompleted: profile.isProfileCompleted,
              suspended: profileSnapshot.exists() ? profileSnapshot.data().suspended === true : false,
              ...(profileSnapshot.exists() && profileSnapshot.data().createdAt
                ? {}
                : { createdAt: serverTimestamp() }),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        });
      },

      async ensureAvatarClaim(profile) {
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
        return onSnapshot(
          matchesQuery,
          (snapshot) => onChange(sortMatches(snapshot.docs.map(mapMatch))),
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

      async createMatch(groupId, match) {
        const ref = await addDoc(collection(getFirebaseDb(), 'matches'), {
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
          attendance: { in: [match.createdBy], maybe: [], out: [] },
          selectedPlayerIds: [match.createdBy],
          roleOverrides: {},
          slotOverrides: {},
          guestSlotOverrides: {},
          guestCount: 0,
          youtubeLinks: [],
          score: { teamA: 0, teamB: 0 },
          goalsByUser: {},
          finalMatchVotes: {},
          votedPlayerIds: [],
          notificationVersion: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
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
          if (data.status !== 'scheduled' || matchIsEnded(data)) {
            throw new Error('La partita è terminata: gli esterni non si possono più modificare.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          if (mode !== '5v5') throw new Error('Gli esterni temporanei valgono solo nel 5v5.');
          const attendance = mapAttendance(data.attendance);
          transaction.update(ref, {
            guestCount: safeGuestCount,
            guestSlotOverrides: pruneGuestSlotOverrides(
              guestSlotRecord(data.guestSlotOverrides, mode),
              safeGuestCount,
            ),
            selectedPlayerIds: selectedFromAttendance(mode, safeGuestCount, attendance),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async setMatchSlot(matchId, playerId, slotId) {
        const actor = await currentActor();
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
          if (data.status !== 'scheduled' || matchIsEnded(data)) {
            throw new Error('La partita è terminata: la formazione è in sola lettura.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          const slot = getPitchSlot(mode, slotId);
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
          const currentSlots = slotRecord(data.slotOverrides, mode);
          const currentGuestSlots = guestSlotRecord(data.guestSlotOverrides, mode);
          if (
            isPitchSlotExplicitlyOccupied(
              { slotOverrides: currentSlots, guestSlotOverrides: currentGuestSlots },
              slotId,
              { kind: 'player', playerId, label: playerId },
            )
          ) {
            throw new Error('Questo slot è già occupato. Scegline uno libero.');
          }
          transaction.update(ref, {
            slotOverrides: nextSlotOverrides(currentSlots, playerId, slotId),
            roleOverrides: nextRoleOverrides(roleRecord(data.roleOverrides), playerId, slot.role),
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
          void actor; // Tutti i membri possono spostare gli esterni negli slot liberi.
          if (data.status !== 'scheduled' || matchIsEnded(data)) {
            throw new Error('La partita è terminata: la formazione è in sola lettura.');
          }
          const mode: MatchMode = data.mode === '8v8' ? '8v8' : '5v5';
          if (mode !== '5v5') throw new Error('Gli esterni temporanei valgono solo nel 5v5.');
          const guestCount = Math.min(5, Math.max(0, numberValue(data.guestCount)));
          if (guestIndex > guestCount) throw new Error('Questo esterno non è più in partita.');
          const slot = getPitchSlot(mode, slotId);
          if (!slot) throw new Error('Slot non valido per questa partita.');
          const currentSlots = slotRecord(data.slotOverrides, mode);
          const currentGuestSlots = guestSlotRecord(data.guestSlotOverrides, mode);
          if (
            isPitchSlotExplicitlyOccupied(
              { slotOverrides: currentSlots, guestSlotOverrides: currentGuestSlots },
              slotId,
              { kind: 'guest', guestId, guestIndex, label: `Esterno ${guestIndex}` },
            )
          ) {
            throw new Error('Questo slot è già occupato. Scegline uno libero.');
          }
          transaction.update(ref, {
            guestSlotOverrides: nextGuestSlotOverrides(currentGuestSlots, guestId, slotId),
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
        const votesSnapshot = await getDocs(collection(db, 'matches', matchId, 'votes'));
        const batch = writeBatch(db);
        votesSnapshot.docs.forEach((voteDoc) => batch.delete(voteDoc.ref));
        // Dedupe push collegati: se la partita viene ricreata non restano
        // eventi orfani con lo stesso id casuale.
        batch.delete(doc(db, 'notificationEvents', `${matchId}_newMatch`));
        batch.delete(doc(db, 'notificationEvents', `${matchId}_votingOpen`));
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
        const actor = await currentActor();
        if (!canManageVoting(actor.email)) {
          throw new Error('Solo l’admin Domenico può inserire il risultato e aprire le pagelle.');
        }
        const deadlineMs = votingDeadlineFromHours(Date.now(), result.votingDurationHours);
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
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
          const goalsByUser = Object.fromEntries(
            playedPlayerIds.map((id) => [id, Math.max(0, Math.floor(result.goalsByUser[id] ?? 0))]),
          );
          const previousVoted = Array.isArray(data.votedPlayerIds)
            ? stringArray(data.votedPlayerIds)
            : [];
          transaction.update(ref, {
            status: 'voting',
            score: {
              teamA: Math.max(0, Math.floor(result.score.teamA)),
              teamB: Math.max(0, Math.floor(result.score.teamB)),
            },
            goalsByUser,
            selectedPlayerIds: selectedFromAttendance(mode, guestCount, attendance),
            playedPlayerIds,
            // Segretezza: le medie restano vuote finché l'admin chiude.
            finalMatchVotes: {},
            votedPlayerIds:
              data.status === 'scheduled'
                ? []
                : previousVoted.filter((id) => playedPlayerIds.includes(id)),
            votingDeadlineAt: Timestamp.fromMillis(deadlineMs),
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async submitVotes(matchId, voterId, votes) {
        const actor = await currentActor();
        if (actor.uid !== voterId) throw new Error('Puoi votare solo a tuo nome.');
        const db = getFirebaseDb();
        const matchRef = doc(db, 'matches', matchId);
        const votesRef = collection(db, 'matches', matchId, 'votes');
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
          const voteSnapshots = await Promise.all(
            entries.map(([targetUid]) => transaction.get(doc(votesRef, `${voterId}_${targetUid}`))),
          );
          entries.forEach(([targetUid, vote], index) => {
            const safeVote = Math.min(10, Math.max(4, Math.round(vote * 2) / 2));
            transaction.set(
              doc(votesRef, `${voterId}_${targetUid}`),
              {
                voterUid: voterId,
                targetUid,
                vote: safeVote,
                ...(voteSnapshots[index]?.exists() ? {} : { createdAt: serverTimestamp() }),
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
          });
          const previousVoted = Array.isArray(matchData.votedPlayerIds)
            ? stringArray(matchData.votedPlayerIds)
            : [];
          transaction.update(matchRef, {
            votedPlayerIds: [...new Set([...previousVoted, voterId])].filter((id) =>
              playedPlayerIds.includes(id),
            ),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async closeVoting(matchId) {
        const actor = await currentActor();
        if (!canManageVoting(actor.email)) {
          throw new Error('Solo l’admin Domenico può chiudere le pagelle.');
        }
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
          transaction.update(ref, {
            status: 'completed',
            finalMatchVotes: computeFinalMatchVotes(playedPlayerIds, votes),
            votedPlayerIds: submittedVoterIds(playedPlayerIds, votes),
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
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
            selectedPlayerIds: selectedFromAttendance(mode, 0, attendance),
            playedPlayerIds: [],
            score: { teamA: 0, teamB: 0 },
            goalsByUser: {},
            finalMatchVotes: {},
            votedPlayerIds: [],
            votingDeadlineAt: deleteField(),
            notificationVersion: nextNotificationVersion(data),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async adminCorrectMatch(matchId, input) {
        const actor = await currentActor();
        if (!isAdminEmail(actor.email)) throw new Error('Solo l’admin può correggere la partita.');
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
            score: validated.value.score,
            finalMatchVotes:
              data.status === 'completed'
                ? computeFinalMatchVotes(playedPlayerIds, votes)
                : {},
            votedPlayerIds: submittedVoterIds(playedPlayerIds, votes),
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
            score:
              typeof data.score === 'object' && data.score !== null ? data.score : {},
            finalMatchVotes:
              typeof data.finalMatchVotes === 'object' && data.finalMatchVotes !== null
                ? data.finalMatchVotes
                : {},
            votedPlayerIds: Array.isArray(data.votedPlayerIds)
              ? stringArray(data.votedPlayerIds)
              : [],
          };
          if (JSON.stringify(nextValues) === JSON.stringify(currentValues)) return;
          transaction.update(ref, {
            ...nextValues,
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
          if (data.status !== 'completed') {
            throw new Error('Solo pagelle concluse si possono riaprire.');
          }
          transaction.update(ref, {
            status: 'voting',
            finalMatchVotes: {},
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
        const votesSnapshot = await getDocs(collection(db, 'matches', matchId, 'votes'));
        const batch = writeBatch(db);
        votesSnapshot.docs.forEach((voteDoc) => batch.delete(voteDoc.ref));
        batch.update(ref, {
          status: 'voting',
          finalMatchVotes: {},
          votedPlayerIds: [],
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
        if (!isAdminEmail(actor.email)) {
          throw new Error('Solo l’admin può creare un sondaggio.');
        }
        if (actor.uid !== poll.createdBy) {
          throw new Error('Puoi creare un sondaggio solo a tuo nome.');
        }
        const validated =
          poll.kind === 'carpool'
            ? validateCarpoolPollInput(poll.question)
            : poll.kind === 'yesNo'
              ? validateYesNoPollInput(poll.question)
              : validatePollInput(poll.question, poll.options);
        if (!validated.ok) throw new Error(validated.error);
        const ref = await addDoc(collection(getFirebaseDb(), 'polls'), {
          groupId,
          question: validated.value.question,
          createdBy: poll.createdBy,
          createdByName: poll.createdByName,
          status: 'open',
          kind: poll.kind ?? 'schedule',
          ...(poll.linkedMatchId ? { linkedMatchId: poll.linkedMatchId } : {}),
          options: validated.value.options,
          votes: {},
          notificationVersion: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return ref.id;
      },

      async votePoll(pollId, uid, optionId) {
        const actor = await currentActor();
        if (actor.uid !== uid) throw new Error('Puoi votare solo a tuo nome.');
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
        if (!isAdminEmail(actor.email)) {
          throw new Error('Solo l’admin può chiudere un sondaggio.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'polls', pollId);
        return runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Sondaggio non trovato.');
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
        if (!isAdminEmail(actor.email)) {
          throw new Error('Solo l’admin può eliminare un sondaggio.');
        }
        const db = getFirebaseDb();
        const [drivers, requests] = await Promise.all([
          getDocs(collection(db, 'polls', pollId, 'carDrivers')),
          getDocs(collection(db, 'polls', pollId, 'rideRequests')),
        ]);
        const batch = writeBatch(db);
        drivers.docs.forEach((driverDoc) => batch.delete(driverDoc.ref));
        requests.docs.forEach((requestDoc) => batch.delete(requestDoc.ref));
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
        const db = getFirebaseDb();
        const pollRef = doc(db, 'polls', pollId);
        const driverRef = doc(db, 'polls', pollId, 'carDrivers', uid);
        const requestSnapshot = await getDocs(collection(db, 'polls', pollId, 'rideRequests'));
        const ownRequestRefs = requestSnapshot.docs
          .filter((requestDoc) => stringValue(requestDoc.data().driverUid) === uid)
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
              if (snapshot.exists()) transaction.delete(snapshot.ref);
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
        if (actor.uid !== passengerUid && !isAdminEmail(actor.email)) {
          throw new Error('Puoi richiedere un passaggio solo a tuo nome.');
        }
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
            version,
            createdAt: existingSnapshot?.data()?.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          return { changed: true, version, driverUid, status: 'pending' as const };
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
            };
          }
          const version = request.version + 1;
          transaction.update(requestRef, {
            status: nextStatus,
            version,
            updatedAt: serverTimestamp(),
          });
          return { changed: true, version, driverUid: request.driverUid, status: nextStatus };
        });
      },
    },
  };
}
