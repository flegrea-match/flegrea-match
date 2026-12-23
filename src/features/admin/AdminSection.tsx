import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CalendarDays,
  Clock3,
  LayoutDashboard,
  ClipboardList,
  Download,
  ExternalLink,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { ROLES } from '../../domain/constants';
import { canAdminChangeMatchFormat, nextMatchMode } from '../../domain/admin';
import { getDerivedMatchState } from '../../domain/matchState';
import { getMatchPhase } from '../../domain/matchPhase';
import {
  checkResultGoals,
  deriveTeamAssignments,
  guestIdsForMatch,
} from '../../domain/resultGoals';
import { isFixedGoalkeeperInGoal } from '../../domain/goalkeeper';
import { getPlayedPlayerIds } from '../../domain/selection';
import { isEffectivelyCompleted, isVotingExpired, isVotingOpen } from '../../domain/voting';
import { selectCanonicalPolls } from '../../domain/polls';
import {
  formatLastSeenDateTime,
  formatLastSeenRelative,
  sortProfilesByLastSeen,
} from '../../domain/lastSeen';
import type { MatchRecord, Player, Role, UserProfile } from '../../domain/types';
import { isTestAccountProfile } from '../../domain/testAccount';
import { PollSection } from '../polls/PollSection';
import { ResultGoalsSection } from '../matches/ResultGoalsSection';

type AdminTab = 'overview' | 'members' | 'matches' | 'polls' | 'pagelle';
type MemberFilter = 'all' | 'active' | 'suspended' | 'incomplete';
type MatchFilter = 'all' | 'todo' | 'upcoming' | 'pagelle' | 'completed';

const FIREBASE_AUTH_URL =
  'https://console.firebase.google.com/project/flegrea-match-b66cb/authentication/users';
const FIREBASE_RULES_URL =
  'https://console.firebase.google.com/project/flegrea-match-b66cb/firestore/databases/-default-/security/rules';

function MemberCard({ profile }: { profile: UserProfile }) {
  const {
    authUser,
    now,
    adminSaving,
    handleAdminUpdateProfile,
    handleAdminFreeAvatar,
    handleAdminSetSuspended,
    handleAdminSetFixedGoalkeeper,
    handleAdminResetCardRatings,
    handleAdminDeleteMember,
    handleAdminSendPasswordReset,
  } = useBrotherhood();
  const [name, setName] = useState(profile.name);
  const [jerseyNumber, setJerseyNumber] = useState(String(profile.jerseyNumber || ''));
  const [roles, setRoles] = useState<Role[]>(profile.favoriteRoles);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const isSelf = authUser?.uid === profile.uid;
  const isTestAccount = isTestAccountProfile(profile);
  const deleteConfirmationTarget = profile.email || profile.name;
  const canConfirmDelete =
    deleteConfirmation.trim().toLowerCase() ===
    deleteConfirmationTarget.trim().toLowerCase();

  const toggleRole = (role: Role) =>
    setRoles((current) =>
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role],
    );

  return (
    <article className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4 space-y-3">
      <div className="flex items-center gap-3">
        <PlayerAvatar name={profile.name || '?'} color={profile.avatarGradient} avatarUrl={profile.avatarUrl || undefined} className="h-11 w-11 text-sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{profile.name || 'Profilo incompleto'} {isSelf && <span className="text-amber-300">(tu, admin)</span>} {isTestAccount && <span className="ml-1 rounded-full border border-cyan-300/40 bg-cyan-400/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-cyan-200">Account test</span>}</p>
          <p className="truncate text-[12px] text-slate-400">{profile.email}</p>
          <p className="text-[11px] font-semibold text-slate-400">
            {isTestAccount ? 'Account test · sola lettura · non giocatore' : profile.isProfileCompleted ? 'Profilo completato' : 'Onboarding da completare'}
            {profile.suspended ? ' • SOSPESO' : ' • attivo'}
            {profile.avatarUrl ? ' • avatar campione' : ' • iniziale'}
            {profile.isFixedGoalkeeper ? ' • PORTIERE FISSO' : ''}
          </p>
          <p className="text-[11px] font-semibold text-cyan-200/80">
            Ultimo accesso: {formatLastSeenRelative(profile.lastSeenAtMs, now)}
            {profile.lastSeenAtMs ? ` · ${formatLastSeenDateTime(profile.lastSeenAtMs)}` : ''}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_76px] gap-2">
        <label className="text-[12px] font-semibold text-slate-300">Nome
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="liquid-input mt-1 w-full px-3 py-2.5 text-xs text-white" />
        </label>
        <label className="text-[12px] font-semibold text-slate-300">Numero
          <input value={jerseyNumber} onChange={(e) => setJerseyNumber(e.target.value)} type="number" min={1} max={99} className="liquid-input mt-1 w-full px-3 py-2.5 text-center text-xs text-white" />
        </label>
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label={`Ruoli di ${profile.name}`}>
        {ROLES.map((role) => (
          <button key={role} type="button" aria-pressed={roles.includes(role)} onClick={() => toggleRole(role)} className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${roles.includes(role) ? 'border-emerald-300/60 bg-emerald-400/25 text-emerald-100' : 'border-white/10 bg-white/[0.04] text-slate-400'}`}>{role}</button>
        ))}
      </div>
      <button type="button" disabled={adminSaving} onClick={() => void handleAdminUpdateProfile(profile.uid, { name, jerseyNumber: Number(jerseyNumber), favoriteRoles: roles })} className="liquid-btn-emerald w-full rounded-2xl py-2.5 text-xs font-bold text-white disabled:opacity-50">Salva nome, numero e ruoli</button>
      <button
        type="button"
        disabled={adminSaving || !profile.isProfileCompleted || isTestAccount}
        aria-pressed={Boolean(profile.isFixedGoalkeeper)}
        onClick={() => setConfirm(profile.isFixedGoalkeeper ? 'removeGoalkeeper' : 'setGoalkeeper')}
        className={`w-full rounded-2xl border py-2.5 text-xs font-extrabold disabled:opacity-40 ${profile.isFixedGoalkeeper ? 'border-cyan-300/60 bg-cyan-400/20 text-cyan-100' : 'border-white/15 bg-white/10 text-white'}`}
      >
        {isTestAccount ? 'Account test: non può essere portiere fisso' : profile.isFixedGoalkeeper ? 'Portiere fisso attivo · rimuovi' : 'Imposta come portiere fisso'}
      </button>
      <p className="text-[11px] leading-relaxed text-slate-400">
        Puoi designare più portieri fissi: ciascuno dichiara le proprie parate
        clamorose/rigori e ha statistiche/badge Muro, visibili a tutti.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={adminSaving || !profile.avatarUrl} onClick={() => setConfirm('avatar')} className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white disabled:opacity-40">Libera avatar</button>
        <button type="button" disabled={adminSaving || !profile.email} onClick={() => setConfirm('reset')} className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white disabled:opacity-40">Reset password</button>
        <button type="button" disabled={adminSaving} onClick={() => setConfirm('resetCardReceived')} className="rounded-2xl border border-cyan-300/35 bg-cyan-400/10 py-2.5 text-xs font-bold text-cyan-100 disabled:opacity-40">Azzera valutazioni carta ricevute</button>
        <button type="button" disabled={adminSaving} onClick={() => setConfirm('resetCardGiven')} className="rounded-2xl border border-cyan-300/35 bg-cyan-400/10 py-2.5 text-xs font-bold text-cyan-100 disabled:opacity-40">Azzera valutazioni carta date</button>
        {!isSelf && (
          <button type="button" disabled={adminSaving} onClick={() => setConfirm(profile.suspended ? 'activate' : 'suspend')} className={`col-span-2 rounded-2xl border py-2.5 text-xs font-bold ${profile.suspended ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-100' : 'border-rose-400/40 bg-rose-500/15 text-rose-100'}`}>
            {profile.suspended ? 'Riattiva accesso app' : 'Sospendi accesso app'}
          </button>
        )}
        {!isSelf && (
          <button
            type="button"
            disabled={adminSaving}
            onClick={() => {
              setDeleteConfirmation('');
              setConfirm('deleteMember');
            }}
            className="col-span-2 inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-400/60 bg-rose-600/25 py-2.5 text-xs font-extrabold text-rose-50 disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" /> Elimina membro dall’app
          </button>
        )}
      </div>
      {confirm === 'deleteMember' && !isSelf && (
        <div className="space-y-3 rounded-2xl border border-rose-400/60 bg-rose-500/10 p-3" role="alert">
          <div className="space-y-1">
            <p className="text-xs font-extrabold text-rose-100">
              Eliminare definitivamente {profile.name || 'questo membro'} dall’app?
            </p>
            <p className="break-all text-[12px] font-bold text-white">
              {profile.name || 'Profilo incompleto'} · {profile.email || 'email non presente'}
            </p>
            <p className="text-[11px] leading-relaxed text-slate-300">
              Vengono rimossi profilo, avatar occupato, valutazioni carta date e
              ricevute, notifiche push, convocazioni future, voti nei sondaggi
              aperti e riferimenti ai passaggi in auto. Sparirà da Classifiche e
              carte. Partite terminate, tabellini e voti pagelle storici restano
              intatti. Prima di continuare, scarica un backup dalla Panoramica admin.
            </p>
            <p className="text-[11px] font-bold leading-relaxed text-amber-100">
              L’account di accesso non viene cancellato dall’app: dopo questa
              operazione eliminalo separatamente in Firebase Console →
              Authentication.
            </p>
          </div>
          <label className="block text-[12px] font-bold text-slate-200">
            Scrivi {profile.email ? 'l’email' : 'il nome'} per confermare
            <input
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={deleteConfirmationTarget}
              className="liquid-input mt-1 w-full px-3 py-2.5 text-xs text-white"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmation('');
                setConfirm(null);
              }}
              className="rounded-2xl border border-white/15 bg-white/10 py-2 text-xs font-bold text-white"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={adminSaving || !canConfirmDelete}
              onClick={() => {
                setConfirm(null);
                setDeleteConfirmation('');
                void handleAdminDeleteMember(profile.uid, profile.name || profile.email);
              }}
              className="rounded-2xl bg-rose-500 py-2 text-xs font-extrabold text-white disabled:opacity-40"
            >
              Elimina definitivamente
            </button>
          </div>
          <a
            href={FIREBASE_AUTH_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-200 underline underline-offset-2"
          >
            Apri Firebase Authentication <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}
      {confirm && confirm !== 'deleteMember' && (
        <div className="space-y-2 rounded-2xl border border-amber-300/40 bg-amber-400/10 p-3" role="alert">
          <p className="text-xs font-bold text-amber-100">
            {confirm === 'avatar' && `Liberare l’avatar campione di ${profile.name}?`}
            {confirm === 'reset' && `Inviare email di reset password a ${profile.email}?`}
            {confirm === 'suspend' && `Sospendere ${profile.name}? Non potrà usare l’app finché non lo riattivi.`}
            {confirm === 'activate' && `Riattivare ${profile.name}?`}
            {confirm === 'setGoalkeeper' && `Aggiungere ${profile.name} ai portieri fissi? Gli altri designati restano attivi.`}
            {confirm === 'removeGoalkeeper' && `Rimuovere ${profile.name} da portiere fisso? Statistiche e badge Muro non saranno più mostrati.`}
            {confirm === 'resetCardReceived' && `Azzerare tutte le valutazioni carta ricevute da ${profile.name}? La carta tornerà provvisoria da ruolo.`}
            {confirm === 'resetCardGiven' && `Azzerare tutte le valutazioni carta date da ${profile.name} ai compagni?`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirm(null)} className="rounded-2xl border border-white/15 bg-white/10 py-2 text-xs font-bold text-white">Annulla</button>
            <button type="button" disabled={adminSaving} onClick={() => {
              const action = confirm;
              setConfirm(null);
              if (action === 'avatar') void handleAdminFreeAvatar(profile.uid);
              if (action === 'reset') void handleAdminSendPasswordReset(profile.email);
              if (action === 'suspend') void handleAdminSetSuspended(profile.uid, true);
              if (action === 'activate') void handleAdminSetSuspended(profile.uid, false);
              if (action === 'setGoalkeeper') void handleAdminSetFixedGoalkeeper(profile.uid, true);
              if (action === 'removeGoalkeeper') void handleAdminSetFixedGoalkeeper(profile.uid, false);
              if (action === 'resetCardReceived') void handleAdminResetCardRatings({ targetUid: profile.uid }, `ricevute da ${profile.name}`);
              if (action === 'resetCardGiven') void handleAdminResetCardRatings({ voterUid: profile.uid }, `date da ${profile.name}`);
            }} className="rounded-2xl bg-amber-400 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-50">Conferma</button>
          </div>
        </div>
      )}
    </article>
  );
}

function LastAccessList({ profiles, now }: { profiles: UserProfile[]; now: number }) {
  const sortedProfiles = useMemo(() => sortProfilesByLastSeen(profiles), [profiles]);

  return (
    <section
      aria-label="Ultimi accessi utenti"
      className="space-y-2 rounded-[24px] border border-white/10 bg-white/[0.04] p-3"
    >
      <div className="flex items-center justify-between gap-3 px-1">
        <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
          <Clock3 className="h-4 w-4 text-cyan-300" /> Ultimi accessi
        </h4>
        <span className="text-[11px] font-semibold text-slate-400">
          {sortedProfiles.length} utenti
        </span>
      </div>
      {sortedProfiles.length === 0 ? (
        <p className="px-1 py-2 text-xs text-slate-400">Nessun profilo registrato.</p>
      ) : (
        <ol className="divide-y divide-white/[0.07]">
          {sortedProfiles.map((profile) => (
            <li key={profile.uid} className="flex min-w-0 items-center gap-3 px-1 py-2.5">
              <PlayerAvatar
                name={profile.name || '?'}
                color={profile.avatarGradient}
                avatarUrl={profile.avatarUrl || undefined}
                className="h-10 w-10 shrink-0 text-xs"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-extrabold text-white">
                  {profile.name || 'Profilo incompleto'}
                  {isTestAccountProfile(profile) ? (
                    <span className="ml-1.5 rounded-full border border-cyan-300/40 bg-cyan-400/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-cyan-200">Account test</span>
                  ) : null}
                  {profile.suspended ? (
                    <span className="ml-1.5 text-[10px] font-extrabold text-rose-300">SOSPESO</span>
                  ) : null}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {profile.email || 'Email non presente'}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11px] font-extrabold text-cyan-100">
                  {formatLastSeenRelative(profile.lastSeenAtMs, now)}
                </p>
                <p className="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-slate-400">
                  {formatLastSeenDateTime(profile.lastSeenAtMs)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="px-1 text-[10px] leading-relaxed text-slate-500">
        Orario Europe/Rome. L’accesso viene registrato a login/apertura e
        aggiornato al massimo ogni 5 minuti.
      </p>
    </section>
  );
}

function MatchAdminCard({ match }: { match: MatchRecord }) {
  const {
    allProfiles,
    friends,
    now,
    adminSaving,
    matchSaving,
    openMatchDetail,
    handleUpdateMatch,
    handleDeleteMatch,
    handleCloseVoting,
    handleAdminUpdateMatchFormat,
    handleAdminCorrectMatch,
    handleAdminReopenVoting,
    handleAdminResetVotes,
    handleAdminSetAttendance,
    handleAdminAddGuestSubstitute,
  } = useBrotherhood();
  const [editingDetails, setEditingDetails] = useState(false);
  const [isoDate, setIsoDate] = useState(match.isoDate);
  const [time, setTime] = useState(match.time);
  const [location, setLocation] = useState(match.location);
  const [pricePerPerson, setPricePerPerson] = useState(match.pricePerPerson ? String(match.pricePerPerson) : '');
  const [editingCorrection, setEditingCorrection] = useState(false);
  const [attendanceIn, setAttendanceIn] = useState<string[]>(match.attendance.in);
  const [playedIds, setPlayedIds] = useState<string[]>(match.playedPlayerIds ?? []);
  const [goals, setGoals] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(match.goalsByUser).map(([id, value]) => [id, String(value)])));
  const [ownGoals, setOwnGoals] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(match.ownGoalsByUser ?? {}).map(([id, value]) => [id, String(value)])));
  const [guestGoals, setGuestGoals] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(match.guestGoalsByGuest ?? {}).map(([id, value]) => [id, String(value)])));
  const [guestOwnGoals, setGuestOwnGoals] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(match.guestOwnGoalsByGuest ?? {}).map(([id, value]) => [id, String(value)])));
  const [goalkeeperSaves, setGoalkeeperSaves] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(match.savesByUser ?? {}).map(([id, value]) => [id, String(value)])));
  const [goalkeeperPenaltySaves, setGoalkeeperPenaltySaves] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(match.penaltySavesByUser ?? {}).map(([id, value]) => [id, String(value)])));
  const [teamA, setTeamA] = useState(String(match.score.teamA));
  const [teamB, setTeamB] = useState(String(match.score.teamB));
  const [duration, setDuration] = useState(6);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [forfaitPlayerId, setForfaitPlayerId] = useState('');
  const state = getDerivedMatchState(match, now);
  const phase = getMatchPhase(match, friends, { isAdmin: true }, now);
  const effectivelyCompleted = isEffectivelyCompleted(match, now);
  const votingOpen = isVotingOpen(match, now);
  const members = useMemo(
    () => allProfiles.filter((profile) => profile.isProfileCompleted && !isTestAccountProfile(profile)),
    [allProfiles],
  );
  const busy = adminSaving || matchSaving;
  const fixedGoalkeepersInGoal = friends.filter(
    (player) => playedIds.includes(player.id) && isFixedGoalkeeperInGoal(match, player, friends),
  );

  const toggleAttendance = (uid: string) => {
    setAttendanceIn((current) => current.includes(uid) ? current.filter((id) => id !== uid) : [...current, uid]);
    if (attendanceIn.includes(uid)) setPlayedIds((current) => current.filter((id) => id !== uid));
  };
  const togglePlayed = (uid: string) =>
    setPlayedIds((current) => current.includes(uid) ? current.filter((id) => id !== uid) : [...current, uid]);

  return (
    <article className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4 space-y-3">
      <div>
        <p className="text-sm font-bold text-white">{match.dateLabel} • {match.time} • {match.mode}</p>
        <p className="text-[12px] text-slate-400">{match.location} • {phase.label} • prossima azione: {phase.nextActionLabel} • creata da {match.createdByName}</p>
        <p className="text-[12px] text-slate-400">Risultato {match.score.teamA}-{match.score.teamB} • confermati {match.attendance.in.length} • giocanti {match.playedPlayerIds?.length ?? 0} • votati {match.votedPlayerIds?.length ?? 0}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => openMatchDetail(match.id)} className="rounded-2xl border border-emerald-300/30 bg-emerald-400/15 py-2.5 text-xs font-bold text-emerald-100">Apri dettaglio</button>
        <button type="button" onClick={() => setEditingDetails((value) => !value)} className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white">Giorno/ora/campo</button>
        <button type="button" onClick={() => setEditingCorrection((value) => !value)} className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white">Correggi presenze/gol</button>
      </div>
      {match.status === 'scheduled' && (
        <div className="space-y-2 rounded-2xl border border-rose-400/25 bg-rose-500/[0.07] p-3">
          <p className="text-xs font-extrabold text-rose-100">
            Forfait ultimo minuto / presenze
          </p>
          <p className="text-[11px] leading-relaxed text-slate-400">
            Segna assente un confermato: esce dai convocati e il primo in
            lista d’attesa sale automaticamente. Poi aggiungi un esterno
            sostituto e sposta squadre/slot dal dettaglio partita.
          </p>
          <select
            value={forfaitPlayerId}
            onChange={(event) => setForfaitPlayerId(event.target.value)}
            className="liquid-input w-full rounded-2xl px-3 py-2.5 text-xs font-bold text-white"
            aria-label="Giocatore in forfait"
          >
            <option value="">Scegli giocatore confermato…</option>
            {match.attendance.in.map((uid) => (
              <option key={uid} value={uid}>
                {members.find((member) => member.uid === uid)?.name ?? uid}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy || !forfaitPlayerId}
              onClick={() => setConfirm('forfait')}
              className="rounded-2xl border border-rose-400/40 bg-rose-500/15 py-2.5 text-xs font-extrabold text-rose-100 disabled:opacity-45"
            >
              Segna forfait/assente
            </button>
            <button
              type="button"
              disabled={busy || match.mode !== '5v5' || match.guestCount >= 5}
              onClick={() => void handleAdminAddGuestSubstitute(match.id)}
              className="rounded-2xl border border-emerald-300/35 bg-emerald-400/15 py-2.5 text-xs font-extrabold text-emerald-100 disabled:opacity-45"
            >
              + Esterno sostituto ({match.guestCount}/5)
            </button>
          </div>
          <button
            type="button"
            onClick={() => openMatchDetail(match.id)}
            className="w-full rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white"
          >
            Correggi squadre/slot in formazione
          </button>
        </div>
      )}
      {canAdminChangeMatchFormat(match, state.isEnded) && (
        <button type="button" disabled={busy} onClick={() => setConfirm('format')} className="w-full rounded-2xl border border-sky-300/35 bg-sky-400/15 py-2.5 text-xs font-bold text-sky-100 disabled:opacity-50">
          Cambia formato in {nextMatchMode(match.mode)} (solo prima della partita)
        </button>
      )}
      {editingDetails && (
        <div className="space-y-2 rounded-2xl bg-black/25 p-3">
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={isoDate} onChange={(e) => setIsoDate(e.target.value)} className="liquid-input liquid-date-time px-3 py-2.5 text-white" />
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="liquid-input liquid-date-time px-3 py-2.5 text-white" />
          </div>
          <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} className="liquid-input w-full px-3 py-2.5 text-xs text-white" />
          <input type="number" min={0} max={1000} step="0.5" inputMode="decimal" aria-label="Quota a persona in euro" placeholder="Quota €/persona (vuota = non mostrata)" value={pricePerPerson} onChange={(e) => setPricePerPerson(e.target.value)} className="liquid-input w-full px-3 py-2.5 text-xs text-white placeholder-slate-500" />
          <button type="button" disabled={busy} onClick={() => void handleUpdateMatch(match.id, { isoDate, time, location, pricePerPerson: Number(pricePerPerson.replace(',', '.')) || undefined }).then((ok) => { if (ok) setEditingDetails(false); })} className="liquid-btn-emerald w-full rounded-2xl py-2.5 text-xs font-bold text-white disabled:opacity-50">Salva giorno, orario e campo</button>
        </div>
      )}
      {editingCorrection && (
        <div className="space-y-3 rounded-2xl bg-black/25 p-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[12px] font-semibold text-slate-300">Gol squadra A<input type="number" min={0} max={99} value={teamA} onChange={(e) => setTeamA(e.target.value)} className="liquid-input mt-1 w-full px-3 py-2.5 text-center text-white" /></label>
            <label className="text-[12px] font-semibold text-slate-300">Gol squadra B<input type="number" min={0} max={99} value={teamB} onChange={(e) => setTeamB(e.target.value)} className="liquid-input mt-1 w-full px-3 py-2.5 text-center text-white" /></label>
          </div>
          <p className="text-[12px] text-slate-400">Spunta confermati e giocanti. I giocanti devono essere tra i confermati.</p>
          <div className="space-y-1.5">
            {members.map((member) => (
              <div key={member.uid} className="flex flex-col gap-2 overflow-hidden rounded-xl bg-white/[0.04] p-2.5">
                <div className="flex min-w-0 items-center gap-2"><span className="min-w-0 flex-1 truncate text-xs font-bold text-white">{member.name}</span>
                <label className="flex items-center gap-1 text-[11px] text-slate-300"><input type="checkbox" checked={attendanceIn.includes(member.uid)} onChange={() => toggleAttendance(member.uid)} /> Confermato</label>
                <label className="flex items-center gap-1 text-[11px] text-slate-300"><input type="checkbox" disabled={!attendanceIn.includes(member.uid)} checked={playedIds.includes(member.uid)} onChange={() => togglePlayed(member.uid)} /> Giocato</label></div><div className="grid grid-cols-2 gap-2"><label className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] font-bold text-slate-300">Gol<input aria-label={`Gol ${member.name}`} type="number" min={0} max={99} disabled={!playedIds.includes(member.uid)} value={goals[member.uid] ?? '0'} onChange={(e) => setGoals((current) => ({ ...current, [member.uid]: e.target.value }))} className="liquid-input w-16 shrink-0 px-2 py-1.5 text-center text-xs text-white disabled:opacity-40" /></label>
                <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] font-bold text-slate-300">Autogol<input aria-label={`Autogol ${member.name}`} type="number" min={0} max={99} disabled={!playedIds.includes(member.uid)} value={ownGoals[member.uid] ?? '0'} onChange={(e) => setOwnGoals((current) => ({ ...current, [member.uid]: e.target.value }))} className="liquid-input w-16 shrink-0 px-2 py-1.5 text-center text-xs text-white disabled:opacity-40" /></label></div>
              </div>
            ))}
          </div>
          {guestIdsForMatch(match).map((guestId) => (
            <div key={guestId} className="flex flex-col gap-2 overflow-hidden rounded-xl bg-white/[0.04] p-2.5 text-xs font-bold text-white">
              <span className="min-w-0 truncate">Esterno {guestId.replace('guest-', '')}</span><div className="grid grid-cols-2 gap-2">
              <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] font-bold text-slate-300">Gol<input aria-label={`Gol esterno ${guestId.replace('guest-', '')}`} type="number" min={0} max={99} value={guestGoals[guestId] ?? '0'} onChange={(e) => setGuestGoals((current) => ({ ...current, [guestId]: e.target.value }))} className="liquid-input w-12 px-2 py-1.5 text-center text-xs text-white" /></label>
              <label className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-black/20 px-2 py-1 text-[11px] font-bold text-slate-300">Autogol<input aria-label={`Autogol esterno ${guestId.replace('guest-', '')}`} type="number" min={0} max={99} value={guestOwnGoals[guestId] ?? '0'} onChange={(e) => setGuestOwnGoals((current) => ({ ...current, [guestId]: e.target.value }))} className="liquid-input w-16 shrink-0 px-2 py-1.5 text-center text-xs text-white" /></label></div>
            </div>
          ))}
          {fixedGoalkeepersInGoal.map((fixedGoalkeeper) => (
            <div key={fixedGoalkeeper.id} className="grid grid-cols-2 gap-2 rounded-xl border border-cyan-300/25 bg-cyan-400/[0.07] p-2.5">
              <p className="col-span-2 text-[11px] font-bold text-cyan-100">Portiere fisso {fixedGoalkeeper.name}: correzione admin</p>
              <label className="text-[11px] font-bold text-slate-300">Parate clamorose<input aria-label={`Parate clamorose ${fixedGoalkeeper.name}`} type="number" min={0} max={99} value={goalkeeperSaves[fixedGoalkeeper.id] ?? '0'} onChange={(e) => setGoalkeeperSaves((current) => ({ ...current, [fixedGoalkeeper.id]: e.target.value }))} className="liquid-input mt-1 w-full px-2 py-1.5 text-center text-xs text-white" /></label>
              <label className="text-[11px] font-bold text-slate-300">Rigori parati<input aria-label={`Rigori parati ${fixedGoalkeeper.name}`} type="number" min={0} max={99} value={goalkeeperPenaltySaves[fixedGoalkeeper.id] ?? '0'} onChange={(e) => setGoalkeeperPenaltySaves((current) => ({ ...current, [fixedGoalkeeper.id]: e.target.value }))} className="liquid-input mt-1 w-full px-2 py-1.5 text-center text-xs text-white" /></label>
            </div>
          ))}
          <p className="text-[11px] leading-relaxed text-slate-400">La correzione admin non può superare il risultato; con esterni o dopo 12 ore la somma può essere inferiore, un eccesso resta errore (autogol per gli avversari).</p>
          <button type="button" disabled={busy} onClick={() => void handleAdminCorrectMatch(match.id, { attendanceIn, playedPlayerIds: playedIds, goalsByUser: Object.fromEntries(playedIds.map((id) => [id, Number(goals[id] ?? 0)])), ownGoalsByUser: Object.fromEntries(playedIds.map((id) => [id, Number(ownGoals[id] ?? 0)])), guestGoalsByGuest: Object.fromEntries(guestIdsForMatch(match).map((id) => [id, Number(guestGoals[id] ?? 0)])), guestOwnGoalsByGuest: Object.fromEntries(guestIdsForMatch(match).map((id) => [id, Number(guestOwnGoals[id] ?? 0)])), savesByUser: Object.fromEntries(fixedGoalkeepersInGoal.map((fixedGoalkeeper) => [fixedGoalkeeper.id, Number(goalkeeperSaves[fixedGoalkeeper.id] ?? 0)])), penaltySavesByUser: Object.fromEntries(fixedGoalkeepersInGoal.map((fixedGoalkeeper) => [fixedGoalkeeper.id, Number(goalkeeperPenaltySaves[fixedGoalkeeper.id] ?? 0)])), teamAssignments: deriveTeamAssignments(match, playedIds.map((id) => friends.find((player) => player.id === id)).filter((player): player is Player => Boolean(player))), score: { teamA: Number(teamA), teamB: Number(teamB) } }).then((ok) => { if (ok) setEditingCorrection(false); })} className="liquid-btn-emerald w-full rounded-2xl py-2.5 text-xs font-bold text-white disabled:opacity-50">Salva correzione admin</button>
        </div>
      )}
      {match.status !== 'scheduled' && (
        <div className="space-y-2 rounded-2xl border border-amber-300/25 bg-amber-400/10 p-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-amber-100">Correzioni avanzate pagelle (Admin)</p>
            <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-200">{duration}h</span>
          </div>
          <input type="range" min={3} max={12} step={1} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="vote-slider w-full" aria-label={`Scadenza pagelle ${duration} ore`} />
          <div className="grid grid-cols-4 gap-1.5">{[3,6,9,12].map((hours) => <button key={hours} type="button" onClick={() => setDuration(hours)} className={`rounded-xl border py-1.5 text-[11px] font-extrabold ${duration === hours ? 'border-amber-300/60 bg-amber-400/25 text-amber-100' : 'border-white/10 text-slate-300'}`}>{hours}h</button>)}</div>
          {votingOpen && <button type="button" disabled={busy} onClick={() => void handleCloseVoting(match.id)} className="w-full rounded-2xl bg-amber-400 py-2.5 text-xs font-extrabold text-slate-950 disabled:opacity-50">Chiudi prima della scadenza (avanzato)</button>}
          {effectivelyCompleted && <button type="button" disabled={busy} onClick={() => void handleAdminReopenVoting(match.id, duration)} className="w-full rounded-2xl border border-amber-300/40 bg-amber-400/15 py-2.5 text-xs font-bold text-amber-100 disabled:opacity-50">Riapri pagelle per {duration} ore</button>}
          <button type="button" disabled={busy} onClick={() => setConfirm('resetVotes')} className="w-full rounded-2xl border border-rose-400/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-100 disabled:opacity-50">Azzera voti e riapri {duration}h</button>
        </div>
      )}
      <button type="button" disabled={busy} onClick={() => setConfirm('delete')} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-100 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Elimina partita</button>
      {confirm && (
        <div className="space-y-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3" role="alert">
          <p className="text-xs font-bold text-rose-100">
            {confirm === 'forfait' && `Segnare forfait/assente ${members.find((member) => member.uid === forfaitPlayerId)?.name ?? 'il giocatore'}? Uscirà dai convocati e salirà la lista d’attesa.`}
            {confirm === 'delete' && 'Eliminare definitivamente partita, voti e pagelle?'}
            {confirm === 'resetVotes' && `Azzerare tutti i voti e riaprire le pagelle per ${duration} ore?`}
            {confirm === 'format' && `Cambiare formato in ${nextMatchMode(match.mode)}? Slot ed esterni verranno azzerati.`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirm(null)} className="rounded-2xl border border-white/15 bg-white/10 py-2 text-xs font-bold text-white">Annulla</button>
            <button type="button" disabled={busy} onClick={() => {
              const action = confirm; setConfirm(null);
              if (action === 'forfait' && forfaitPlayerId) void handleAdminSetAttendance(match.id, forfaitPlayerId, 'out');
              if (action === 'delete') void handleDeleteMatch(match.id);
              if (action === 'resetVotes') void handleAdminResetVotes(match.id, duration);
              if (action === 'format') void handleAdminUpdateMatchFormat(match.id, nextMatchMode(match.mode));
            }} className="rounded-2xl bg-rose-500 py-2 text-xs font-extrabold text-white disabled:opacity-50">Conferma</button>
          </div>
        </div>
      )}
    </article>
  );
}

function matchCheck(match: MatchRecord, friends: Player[], nowMs: number = Date.now()) {
  const playedPlayers = getPlayedPlayerIds(match)
    .map((id) => friends.find((player) => player.id === id))
    .filter((player): player is Player => Boolean(player));
  return checkResultGoals(
    match,
    deriveTeamAssignments(match, playedPlayers),
    (id) => friends.find((player) => player.id === id)?.name ?? 'Giocante',
    nowMs,
  );
}

function StatCard({
  label,
  value,
  tone = 'text-white',
  onClick,
}: {
  label: string;
  value: number;
  tone?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-[22px] border border-white/10 bg-white/[0.04] p-3 text-left active:scale-[0.98]"
    >
      <span className={`block text-xl font-extrabold ${tone}`}>{value}</span>
      <span className="mt-0.5 block text-[11px] font-semibold leading-tight text-slate-400">
        {label}
      </span>
    </button>
  );
}

function PagelleAdminCard({ match }: { match: MatchRecord }) {
  const {
    friends,
    now,
    matchSaving,
    adminSaving,
    openMatchDetail,
    handleCloseVoting,
    handleAdminReopenVoting,
    handleAdminResetVotes,
    handleAdminExtendVoting,
    handleAdminDeleteVoterVotes,
  } = useBrotherhood();
  const [duration, setDuration] = useState(6);
  const [confirm, setConfirm] = useState<string | null>(null);
  const busy = matchSaving || adminSaving;
  const phase = getMatchPhase(match, friends, { isAdmin: true }, now);
  const effectivelyCompleted = isEffectivelyCompleted(match, now);
  const votingOpen = isVotingOpen(match, now);
  const playedIds = getPlayedPlayerIds(match);
  const votedIds = (match.votedPlayerIds ?? []).filter((id) => playedIds.includes(id));
  const missingVoters = playedIds.filter((id) => !votedIds.includes(id));
  const nameOf = (id: string) => friends.find((player) => player.id === id)?.name ?? 'Giocante';

  return (
    <article className="space-y-3 rounded-[24px] border border-white/10 bg-white/[0.04] p-4">
      <div>
        <p className="text-sm font-bold text-white">
          {match.dateLabel} • {match.time} • {match.mode}
        </p>
        <p className="text-[12px] text-slate-400">
          {match.location} • {match.score.teamA}-{match.score.teamB} •{' '}
          {phase.label} • prossima azione: {phase.nextActionLabel}
        </p>
        {match.goalsOverrideReason && (
          <p className="mt-1 rounded-xl border border-amber-300/30 bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100">
            Sblocco somme admin: {match.goalsOverrideReason}
          </p>
        )}
      </div>

      {match.status === 'scheduled' && (
        <ResultGoalsSection
          key={`${match.id}-${JSON.stringify(match.goalsByUser)}-${JSON.stringify(match.ownGoalsByUser ?? {})}-${JSON.stringify(match.guestGoalsByGuest ?? {})}-${JSON.stringify(match.guestOwnGoalsByGuest ?? {})}-${JSON.stringify(match.savesByUser ?? {})}-${JSON.stringify(match.penaltySavesByUser ?? {})}`}
          match={match}
          variant="advanced"
        />
      )}

      {votingOpen && (
        <div className="space-y-2 rounded-2xl border border-amber-300/25 bg-amber-400/[0.07] p-3">
          <p className="text-xs font-bold text-amber-100">
            Mancano i voti di:{' '}
            {missingVoters.length ? missingVoters.map(nameOf).join(', ') : 'nessuno, tutti hanno votato'}.
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 3, 6].map((hours) => (
              <button
                key={hours}
                type="button"
                disabled={busy}
                onClick={() => void handleAdminExtendVoting(match.id, hours)}
                className="rounded-xl border border-amber-300/35 bg-amber-400/15 py-2 text-[11px] font-extrabold text-amber-100 disabled:opacity-50"
              >
                Proroga +{hours}h
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirm('closePartial')}
            className="w-full rounded-2xl bg-amber-400 py-2.5 text-xs font-extrabold text-slate-950 disabled:opacity-50"
          >
            Chiudi prima della scadenza{missingVoters.length ? ' (mancanti = 6 implicito)' : ''}
          </button>
          {votedIds.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Azzera voti di un singolo giocatore
              </p>
              {votedIds.map((voterId) => (
                <button
                  key={voterId}
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirm(`deleteVotes:${voterId}`)}
                  className="flex w-full items-center justify-between rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-100 disabled:opacity-50"
                >
                  <span>{nameOf(voterId)}</span>
                  <span>Azzera i suoi voti</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {match.status !== 'scheduled' && (
        <div className="space-y-2 rounded-2xl bg-black/25 p-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-white">Correzioni avanzate: riapertura/reset</p>
            <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-200">
              {duration}h
            </span>
          </div>
          <input
            type="range"
            min={3}
            max={12}
            step={1}
            value={duration}
            onChange={(event) => setDuration(Number(event.target.value))}
            className="vote-slider w-full"
            aria-label={`Durata riapertura pagelle ${duration} ore`}
          />
          {effectivelyCompleted && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAdminReopenVoting(match.id, duration)}
              className="w-full rounded-2xl border border-amber-300/40 bg-amber-400/15 py-2.5 text-xs font-extrabold text-amber-100 disabled:opacity-50"
            >
              Riapri pagelle per {duration} ore
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirm('resetAll')}
            className="w-full rounded-2xl border border-rose-400/40 bg-rose-500/15 py-2.5 text-xs font-extrabold text-rose-100 disabled:opacity-50"
          >
            Azzera tutti i voti e riapri {duration}h
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={() => openMatchDetail(match.id)}
        className="w-full rounded-2xl border border-emerald-300/30 bg-emerald-400/15 py-2.5 text-xs font-bold text-emerald-100"
      >
        Apri dettaglio partita
      </button>

      {confirm && (
        <div className="space-y-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3" role="alert">
          <p className="text-xs font-bold text-rose-100">
            {confirm === 'closePartial' &&
              `Chiudere prima della scadenza${missingVoters.length ? `? I voti mancanti di ${missingVoters.map(nameOf).join(', ')} varranno 6 implicito` : ''}. Medie e MVP verranno rivelati.`}
            {confirm === 'resetAll' &&
              `Azzerare tutti i voti e riaprire le pagelle per ${duration} ore?`}
            {confirm.startsWith('deleteVotes:') &&
              `Azzerare solo i voti dati da ${nameOf(confirm.split(':')[1])}? Potrà votare di nuovo finché le pagelle sono aperte.`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirm(null)}
              className="rounded-2xl border border-white/15 bg-white/10 py-2 text-xs font-bold text-white"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const action = confirm;
                setConfirm(null);
                if (action === 'closePartial') void handleCloseVoting(match.id);
                if (action === 'resetAll') void handleAdminResetVotes(match.id, duration);
                if (action.startsWith('deleteVotes:')) {
                  void handleAdminDeleteVoterVotes(match.id, action.split(':')[1]);
                }
              }}
              className="rounded-2xl bg-rose-500 py-2 text-xs font-extrabold text-white disabled:opacity-50"
            >
              Conferma
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function AdminSection() {
  const {
    isAdmin,
    allProfiles,
    friends,
    sortedMatches,
    polls,
    upcomingMatch,
    now,
    openMatchDetail,
    closeAdminPanel,
    adminSaving,
    handleAdminExportBackup,
    triggerToast,
  } = useBrotherhood();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [memberQuery, setMemberQuery] = useState('');
  const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
  const [matchQuery, setMatchQuery] = useState('');
  const [matchFilter, setMatchFilter] = useState<MatchFilter>('all');
  if (!isAdmin) return null;

  const endedScheduled = sortedMatches.filter(
    (match) => match.status === 'scheduled' && getDerivedMatchState(match, now).isEnded,
  );
  const resultMissing = endedScheduled.filter((match) => !match.resultEntered);
  const goalsTodo = endedScheduled.filter(
    (match) => match.resultEntered && !matchCheck(match, friends, now).readyToOpenVoting,
  );
  const readyToOpen = endedScheduled.filter(
    (match) => matchCheck(match, friends, now).readyToOpenVoting,
  );
  const votingOpen = sortedMatches.filter((match) => isVotingOpen(match, now));
  const votingExpired = sortedMatches.filter((match) => isVotingExpired(match, now));
  const canonicalPolls = selectCanonicalPolls(polls, upcomingMatch?.id, upcomingMatch, now);
  const activePolls = canonicalPolls.polls.filter((poll) => poll.status === 'open');
  const realProfiles = allProfiles.filter((profile) => !isTestAccountProfile(profile));
  const testAccounts = allProfiles.filter((profile) => isTestAccountProfile(profile));
  const suspended = realProfiles.filter((profile) => profile.suspended);
  const incomplete = realProfiles.filter((profile) => !profile.isProfileCompleted);
  const upcoming = sortedMatches
    .filter(
      (match) => match.status === 'scheduled' && !getDerivedMatchState(match, now).isEnded,
    )
    .sort((a, b) => `${a.isoDate}T${a.time}`.localeCompare(`${b.isoDate}T${b.time}`))
    .slice(0, 3);
  const urgentMatches = [
    ...resultMissing,
    ...goalsTodo,
    ...readyToOpen,
  ].filter(
    (match, index, list) => list.findIndex((item) => item.id === match.id) === index,
  );

  const filteredMembers = allProfiles.filter((profile) => {
    const query = memberQuery.trim().toLowerCase();
    const matchesQuery =
      !query ||
      profile.name.toLowerCase().includes(query) ||
      profile.email.toLowerCase().includes(query) ||
      String(profile.jerseyNumber).includes(query);
    const matchesFilter =
      memberFilter === 'all' ||
      (memberFilter === 'active' && !isTestAccountProfile(profile) && !profile.suspended && profile.isProfileCompleted) ||
      (memberFilter === 'suspended' && profile.suspended) ||
      (memberFilter === 'incomplete' && !profile.isProfileCompleted);
    return matchesQuery && matchesFilter;
  });

  const filteredMatches = sortedMatches.filter((match) => {
    const query = matchQuery.trim().toLowerCase();
    const matchesQuery =
      !query ||
      `${match.dateLabel} ${match.time} ${match.location} ${match.mode} ${match.createdByName}`
        .toLowerCase()
        .includes(query);
    const ended = getDerivedMatchState(match, now).isEnded;
    const matchesFilter =
      matchFilter === 'all' ||
      (matchFilter === 'todo' && match.status === 'scheduled' && ended) ||
      (matchFilter === 'upcoming' && match.status === 'scheduled' && !ended) ||
      (matchFilter === 'pagelle' && (isVotingOpen(match, now) || (match.status === 'scheduled' && ended))) ||
      (matchFilter === 'completed' && isEffectivelyCompleted(match, now));
    return matchesQuery && matchesFilter;
  });

  const pagelleMatches = sortedMatches.filter(
    (match) =>
      match.status !== 'scheduled' ||
      getDerivedMatchState(match, now).isEnded,
  );

  const tabs: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Panoramica', icon: LayoutDashboard, badge: urgentMatches.length },
    { id: 'members', label: 'Membri', icon: Users, badge: suspended.length + incomplete.length },
    { id: 'matches', label: 'Partite', icon: CalendarDays, badge: endedScheduled.length },
    { id: 'polls', label: 'Sondaggi', icon: BarChart3, badge: activePolls.length },
    { id: 'pagelle', label: 'Pagelle', icon: Star, badge: votingOpen.length + readyToOpen.length },
  ];
  const activeTabIndex = tabs.findIndex((item) => item.id === tab);

  // Copia di sicurezza completa scaricabile: documenti grezzi del gruppo,
  // incluse sottocollezioni voti (pagelle concluse/scadute), autisti e
  // richieste passaggio. Senza i voti, le medie delle pagelle chiuse
  // automaticamente non sarebbero ricostruibili. Vedi domain/backup.ts.
  const downloadBackup = async () => {
    const payload = await handleAdminExportBackup();
    if (!payload) return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `flegreamatch-backup-${payload.exportedAt.slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    triggerToast(
      `Backup scaricato: ${payload.counts.users} profili (account test incluso), ${payload.counts.matches} partite, ${payload.counts.matchVotes} voti pagelle, ${payload.counts.polls} sondaggi. Conservalo in un posto sicuro.`,
    );
  };

  return (
    <div
      className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden text-left"
      aria-label="Pannello admin Domenico"
    >
      <header className="shrink-0 px-4 pt-[calc(env(safe-area-inset-top)+32px)] pb-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Torna al Profilo"
            onClick={closeAdminPanel}
            className="liquid-glass-subtle flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white active:scale-95 transition-transform"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 truncate text-lg font-extrabold text-white">
              <ShieldCheck className="h-5 w-5 shrink-0 text-amber-300" /> Pannello admin
            </h3>
            <p className="truncate text-[11px] text-slate-400">
              Solo Domenico · gestione Brotherhood
            </p>
          </div>
        </div>
      </header>

      <main className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pt-1 pb-[calc(env(safe-area-inset-bottom)+101px)] no-scrollbar">
        <div className="liquid-glass rounded-[22px] p-2">
          <div className="grid grid-cols-2 gap-2">
            <a
              href={FIREBASE_AUTH_URL}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3 py-2.5 text-[11px] font-extrabold text-white"
            >
              Account Auth <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={FIREBASE_RULES_URL}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3 py-2.5 text-[11px] font-extrabold text-white"
            >
              Regole Firestore <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <StatCard label="Risultato mancante" value={resultMissing.length} tone="text-rose-300" onClick={() => setTab('pagelle')} />
            <StatCard label="Gol da quadrare" value={goalsTodo.length} tone="text-amber-300" onClick={() => setTab('pagelle')} />
            <StatCard label="Pagelle da aprire" value={readyToOpen.length} tone="text-emerald-300" onClick={() => setTab('pagelle')} />
            <StatCard label="Pagelle aperte" value={votingOpen.length} tone="text-amber-200" onClick={() => setTab('pagelle')} />
            <StatCard label="Sondaggi attivi" value={activePolls.length} onClick={() => setTab('polls')} />
            <StatCard label="Membri reali" value={realProfiles.length} onClick={() => setTab('members')} />
          </div>
          <p className="-mt-2 text-[11px] text-slate-400">
            Sospesi: {suspended.length} • profili incompleti: {incomplete.length} •
            account test non conteggiati: {testAccounts.length} • pagelle scadute
            finalizzate automaticamente: {votingExpired.length}
          </p>

          <button
            type="button"
            disabled={adminSaving}
            onClick={() => void downloadBackup()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-emerald-300/30 bg-emerald-400/15 py-3 text-xs font-bold text-emerald-100 active:scale-[0.98] disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> {adminSaving ? 'Preparo il backup…' : 'Scarica backup completo (JSON)'}
          </button>
          <p className="-mt-2 text-[11px] leading-relaxed text-slate-400">
            Copia completa di membri, avatar, partite, presenze, gol, voti delle
            pagelle concluse, sondaggi e passaggi auto. Scaricala prima delle
            modifiche importanti e dopo ogni partita, e conservala in un posto
            sicuro: contiene email e voti, non condividerla nel gruppo. Non
            include password né notifiche push, che si ricreano a mano.
          </p>

          <LastAccessList profiles={allProfiles} now={now} />

          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
              <AlertTriangle className="h-4 w-4 text-amber-300" /> Azioni urgenti
            </h4>
            {urgentMatches.length === 0 ? (
              <p className="rounded-2xl border border-emerald-300/25 bg-emerald-400/10 px-3 py-2.5 text-xs font-semibold text-emerald-100">
                Nessun collo di bottiglia: risultati, gol e pagelle sono in ordine.
              </p>
            ) : (
              urgentMatches.map((match) => {
                const phase = getMatchPhase(match, friends, { isAdmin: true }, now);
                const reason = `${phase.label}: ${phase.nextActionLabel}.`;
                return (
                  <button
                    key={match.id}
                    type="button"
                    onClick={() => setTab('pagelle')}
                    className="w-full rounded-[22px] border border-amber-300/25 bg-amber-400/[0.07] p-3 text-left active:scale-[0.99]"
                  >
                    <span className="block text-xs font-extrabold text-white">
                      {match.dateLabel} • {match.time} • {match.location}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-amber-100/85">
                      {reason}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="space-y-2">
            <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
              <CalendarDays className="h-4 w-4 text-emerald-300" /> Prossime partite
            </h4>
            {upcoming.length === 0 ? (
              <p className="text-xs text-slate-400">Nessuna partita in programma.</p>
            ) : (
              upcoming.map((match) => (
                <button
                  key={match.id}
                  type="button"
                  onClick={() => openMatchDetail(match.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-white/[0.04] p-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-extrabold text-white">
                      {match.dateLabel} • {match.time}
                    </span>
                    <span className="block truncate text-[11px] text-slate-400">
                      {match.location} • {match.mode} • confermati {match.attendance.in.length}
                    </span>
                  </span>
                  <ClipboardList className="h-4 w-4 shrink-0 text-emerald-300" />
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'members' && (
        <div className="space-y-3">
          <label className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/25 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={memberQuery}
              onChange={(event) => setMemberQuery(event.target.value)}
              placeholder="Cerca nome, email o numero"
              className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-white outline-none placeholder:text-slate-500"
            />
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {([
              ['all', 'Tutti'],
              ['active', 'Attivi'],
              ['suspended', 'Sospesi'],
              ['incomplete', 'Incompleti'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMemberFilter(value)}
                className={`rounded-xl border py-2 text-[11px] font-extrabold ${
                  memberFilter === value
                    ? 'border-amber-300/60 bg-amber-400/25 text-amber-100'
                    : 'border-white/10 text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
            <Users className="h-3.5 w-3.5" /> {filteredMembers.length} profili mostrati
          </p>
          {filteredMembers.length === 0 && (
            <p className="text-xs text-slate-300">Nessun membro con questi filtri.</p>
          )}
          {filteredMembers.map((profile) => (
            <MemberCard
              key={`${profile.uid}-${profile.name}-${profile.jerseyNumber}-${profile.favoriteRoles.join('-')}-${profile.suspended ? 's' : 'a'}-${profile.isFixedGoalkeeper ? 'gk' : 'no-gk'}`}
              profile={profile}
            />
          ))}
        </div>
      )}

      {tab === 'matches' && (
        <div className="space-y-3">
          <label className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/25 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={matchQuery}
              onChange={(event) => setMatchQuery(event.target.value)}
              placeholder="Cerca data, campo, formato o creatore"
              className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-white outline-none placeholder:text-slate-500"
            />
          </label>
          <div className="grid grid-cols-5 gap-1.5">
            {([
              ['all', 'Tutte'],
              ['todo', 'Da chiudere'],
              ['upcoming', 'Prossime'],
              ['pagelle', 'Pagelle'],
              ['completed', 'Concluse'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMatchFilter(value)}
                className={`rounded-xl border px-1 py-2 text-[10px] font-extrabold leading-tight ${
                  matchFilter === value
                    ? 'border-amber-300/60 bg-amber-400/25 text-amber-100'
                    : 'border-white/10 text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {filteredMatches.length === 0 && (
            <p className="text-xs text-slate-300">Nessuna partita con questi filtri.</p>
          )}
          {filteredMatches.map((match) => (
            <MatchAdminCard
              key={`${match.id}-${match.status}-${match.isoDate}-${match.time}-${match.location}-${match.mode}-${match.guestCount}-${match.attendance.in.join(',')}`}
              match={match}
            />
          ))}
        </div>
      )}

      {tab === 'polls' && (
        <div className="space-y-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
            <BarChart3 className="h-3.5 w-3.5" /> {activePolls.length} sondaggi attivi su {canonicalPolls.polls.length} (giorno/orario solo senza partita; doccia/auto scadono a inizio)
          </p>
          <PollSection />
        </div>
      )}

      {tab === 'pagelle' && (
        <div className="space-y-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
            <Star className="h-3.5 w-3.5 text-amber-300" />
            Tabellino unico: dopo 12 ore le dichiarazioni mancanti valgono 0 automatico; eccessi da correggere. A scadenza le pagelle si finalizzano da sole; qui restano solo correzioni avanzate Admin.
          </p>
          {pagelleMatches.length === 0 && (
            <p className="text-xs text-slate-300">Nessuna partita terminata o con pagelle.</p>
          )}
          {pagelleMatches.map((match) => (
            <PagelleAdminCard key={`${match.id}-${match.status}`} match={match} />
          ))}
        </div>
      )}
      </main>

      <nav
        aria-label="Sezioni pannello admin"
        className="absolute inset-x-3 bottom-[max(2px,calc(env(safe-area-inset-bottom)-3px))] z-30"
      >
        <div className="ios-liquid-dock relative grid grid-cols-5 items-center rounded-[28px] p-1">
          <div
            className="ios-liquid-lens pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(20%-2px)] rounded-[24px] transition-transform duration-300"
            style={{
              transform: `translateX(${activeTabIndex * 100}%)`,
              transitionTimingFunction: 'cubic-bezier(0.34, 1.45, 0.64, 1)',
            }}
          />
          {tabs.map((item) => {
            const Icon = item.icon;
            const isActive = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-pressed={isActive}
                className={`relative z-10 flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-[24px] px-0.5 py-1.5 transition-all duration-200 ${
                  isActive ? 'scale-[1.03] text-white' : 'text-slate-300/75 hover:text-white'
                }`}
              >
                <span className="relative">
                  <Icon
                    className={`h-5 w-5 ${
                      isActive
                        ? 'text-amber-300 drop-shadow-[0_0_8px_rgba(252,211,77,0.7)]'
                        : ''
                    }`}
                  />
                  {Boolean(item.badge) && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white">
                      {item.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`max-w-full truncate text-[10px] leading-tight tracking-tight ${
                    isActive ? 'font-bold text-white' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
