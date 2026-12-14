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
  doc,
  getDocs,
  onSnapshot,
  query,
  getDoc,
  runTransaction,
  serverTimestamp,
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
import { canEditYoutubeLinks, sanitizeYoutubeLinks } from '../../domain/youtubeLinks';
import type {
  MatchAttendance,
  MatchMode,
  MatchRecord,
  MatchStatus,
  Player,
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
        return onSnapshot(
          collection(getFirebaseDb(), 'matches', matchId, 'votes'),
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
      },

      async createMatch(groupId, match) {
        const ref = await addDoc(collection(getFirebaseDb(), 'matches'), {
          groupId,
          mode: match.mode,
          isoDate: match.isoDate,
          dateLabel: match.dateLabel,
          time: match.time,
          location: match.location,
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
        if (!canMoveRegisteredPlayer(playerId, actor.uid, actor.email)) {
          throw new Error('Puoi spostare solo il tuo avatar. Solo l’admin può spostare gli altri giocatori.');
        }
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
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
          assertCanManageMatch(data, actor, 'spostare gli esterni');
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
          transaction.update(ref, {
            isoDate: validated.value.isoDate,
            dateLabel: validated.value.dateLabel,
            time: validated.value.time,
            location: validated.value.location,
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
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          assertCanManageMatch(data, actor, 'inserire o modificare il risultato');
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
            playedPlayerIds.map((id) => [id, Math.max(0, result.goalsByUser[id] ?? 0)]),
          );
          transaction.update(ref, {
            status: 'voting',
            score: result.score,
            goalsByUser,
            selectedPlayerIds: selectedFromAttendance(mode, guestCount, attendance),
            playedPlayerIds,
            updatedAt: serverTimestamp(),
          });
        });
      },

      async submitVotes(matchId, voterId, votes) {
        const db = getFirebaseDb();
        const matchRef = doc(db, 'matches', matchId);
        const votesRef = collection(db, 'matches', matchId, 'votes');
        // Firestore web non consente query dentro una transazione: leggiamo i voti
        // esistenti subito prima e poi aggiorniamo partita+voti in transazione.
        const votesSnapshot = await getDocs(votesRef);
        await runTransaction(db, async (transaction) => {
          const matchSnapshot = await transaction.get(matchRef);
          if (!matchSnapshot.exists()) throw new Error('Partita non trovata.');
          const matchData = matchSnapshot.data();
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

          const allVotes = new Map<string, { voterUid: string; targetUid: string; vote: number }>();
          votesSnapshot.docs.forEach((voteDoc) => {
            const data = voteDoc.data();
            allVotes.set(voteDoc.id, {
              voterUid: stringValue(data.voterUid),
              targetUid: stringValue(data.targetUid),
              vote: numberValue(data.vote),
            });
          });

          Object.entries(votes).forEach(([targetUid, vote]) => {
            if (targetUid === voterId || !playedPlayerIds.includes(targetUid)) return;
            const safeVote = Math.min(10, Math.max(4, vote));
            const voteId = `${voterId}_${targetUid}`;
            allVotes.set(voteId, { voterUid: voterId, targetUid, vote: safeVote });
            transaction.set(
              doc(votesRef, voteId),
              {
                voterUid: voterId,
                targetUid,
                vote: safeVote,
                ...(votesSnapshot.docs.some((voteDoc) => voteDoc.id === voteId)
                  ? {}
                  : { createdAt: serverTimestamp() }),
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
          });

          const totals = new Map<string, { sum: number; count: number }>();
          allVotes.forEach(({ voterUid, targetUid, vote }) => {
            if (!playedPlayerIds.includes(voterUid) || !playedPlayerIds.includes(targetUid)) return;
            const current = totals.get(targetUid) ?? { sum: 0, count: 0 };
            totals.set(targetUid, { sum: current.sum + vote, count: current.count + 1 });
          });
          const finalMatchVotes = Object.fromEntries(
            [...totals.entries()].map(([targetUid, total]) => [
              targetUid,
              Number((total.sum / total.count).toFixed(2)),
            ]),
          );
          const submittedVoters = new Set(
            [...allVotes.values()]
              .filter(
                (vote) =>
                  playedPlayerIds.includes(vote.voterUid) &&
                  playedPlayerIds.includes(vote.targetUid),
              )
              .map((vote) => vote.voterUid),
          );
          const everyoneVoted =
            playedPlayerIds.length > 0 &&
            playedPlayerIds.every((id) => submittedVoters.has(id));

          transaction.update(matchRef, {
            finalMatchVotes,
            ...(everyoneVoted ? { status: 'completed' } : {}),
            updatedAt: serverTimestamp(),
          });
        });
      },

      async closeVoting(matchId) {
        const actor = await currentActor();
        const db = getFirebaseDb();
        const ref = doc(db, 'matches', matchId);
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(ref);
          if (!snapshot.exists()) throw new Error('Partita non trovata.');
          const data = snapshot.data();
          assertCanManageMatch(data, actor, 'chiudere le pagelle');
          if (data.status !== 'voting') {
            throw new Error('Le pagelle di questa partita non sono aperte.');
          }
          transaction.update(ref, {
            status: 'completed',
            updatedAt: serverTimestamp(),
          });
        });
      },
    },
  };
}
