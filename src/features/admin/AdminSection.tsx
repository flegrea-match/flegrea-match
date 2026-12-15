import { useMemo, useState } from 'react';
import { ShieldCheck, Trash2 } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { PlayerAvatar } from '../../components/ui/PlayerAvatar';
import { ROLES } from '../../domain/constants';
import { canAdminChangeMatchFormat, nextMatchMode } from '../../domain/admin';
import { getDerivedMatchState } from '../../domain/matchState';
import type { MatchRecord, Role, UserProfile } from '../../domain/types';
import { PollSection } from '../polls/PollSection';

type AdminTab = 'members' | 'matches' | 'polls';

function MemberCard({ profile }: { profile: UserProfile }) {
  const {
    authUser,
    adminSaving,
    handleAdminUpdateProfile,
    handleAdminFreeAvatar,
    handleAdminSetSuspended,
    handleAdminSendPasswordReset,
  } = useBrotherhood();
  const [name, setName] = useState(profile.name);
  const [jerseyNumber, setJerseyNumber] = useState(String(profile.jerseyNumber || ''));
  const [roles, setRoles] = useState<Role[]>(profile.favoriteRoles);
  const [confirm, setConfirm] = useState<string | null>(null);
  const isSelf = authUser?.uid === profile.uid;

  const toggleRole = (role: Role) =>
    setRoles((current) =>
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role],
    );

  return (
    <article className="rounded-[24px] border border-white/10 bg-white/[0.04] p-4 space-y-3">
      <div className="flex items-center gap-3">
        <PlayerAvatar name={profile.name || '?'} color={profile.avatarGradient} avatarUrl={profile.avatarUrl || undefined} className="h-11 w-11 text-sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{profile.name || 'Profilo incompleto'} {isSelf && <span className="text-amber-300">(tu, admin)</span>}</p>
          <p className="truncate text-[12px] text-slate-400">{profile.email}</p>
          <p className="text-[11px] font-semibold text-slate-400">
            {profile.isProfileCompleted ? 'Profilo completato' : 'Onboarding da completare'}
            {profile.suspended ? ' • SOSPESO' : ' • attivo'}
            {profile.avatarUrl ? ' • avatar campione' : ' • iniziale'}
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
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={adminSaving || !profile.avatarUrl} onClick={() => setConfirm('avatar')} className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white disabled:opacity-40">Libera avatar</button>
        <button type="button" disabled={adminSaving || !profile.email} onClick={() => setConfirm('reset')} className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white disabled:opacity-40">Reset password</button>
        {!isSelf && (
          <button type="button" disabled={adminSaving} onClick={() => setConfirm(profile.suspended ? 'activate' : 'suspend')} className={`col-span-2 rounded-2xl border py-2.5 text-xs font-bold ${profile.suspended ? 'border-emerald-300/40 bg-emerald-400/15 text-emerald-100' : 'border-rose-400/40 bg-rose-500/15 text-rose-100'}`}>
            {profile.suspended ? 'Riattiva accesso app' : 'Sospendi accesso app'}
          </button>
        )}
      </div>
      {confirm && (
        <div className="space-y-2 rounded-2xl border border-amber-300/40 bg-amber-400/10 p-3" role="alert">
          <p className="text-xs font-bold text-amber-100">
            {confirm === 'avatar' && `Liberare l’avatar campione di ${profile.name}?`}
            {confirm === 'reset' && `Inviare email di reset password a ${profile.email}?`}
            {confirm === 'suspend' && `Sospendere ${profile.name}? Non potrà usare l’app finché non lo riattivi.`}
            {confirm === 'activate' && `Riattivare ${profile.name}?`}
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
            }} className="rounded-2xl bg-amber-400 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-50">Conferma</button>
          </div>
        </div>
      )}
    </article>
  );
}

function MatchAdminCard({ match }: { match: MatchRecord }) {
  const {
    allProfiles,
    now,
    adminSaving,
    matchSaving,
    openMatchDetail,
    openResultEntry,
    handleUpdateMatch,
    handleDeleteMatch,
    handleCloseVoting,
    handleAdminUpdateMatchFormat,
    handleAdminCorrectMatch,
    handleAdminReopenVoting,
    handleAdminResetVotes,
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
  const [teamA, setTeamA] = useState(String(match.score.teamA));
  const [teamB, setTeamB] = useState(String(match.score.teamB));
  const [duration, setDuration] = useState(6);
  const [confirm, setConfirm] = useState<string | null>(null);
  const state = getDerivedMatchState(match, now);
  const members = useMemo(() => allProfiles.filter((profile) => profile.isProfileCompleted), [allProfiles]);
  const busy = adminSaving || matchSaving;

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
        <p className="text-[12px] text-slate-400">{match.location} • {state.label} • creata da {match.createdByName}</p>
        <p className="text-[12px] text-slate-400">Risultato {match.score.teamA}-{match.score.teamB} • confermati {match.attendance.in.length} • giocanti {match.playedPlayerIds?.length ?? 0} • votati {match.votedPlayerIds?.length ?? 0}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => openMatchDetail(match.id)} className="rounded-2xl border border-emerald-300/30 bg-emerald-400/15 py-2.5 text-xs font-bold text-emerald-100">Apri dettaglio</button>
        <button type="button" onClick={() => setEditingDetails((value) => !value)} className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white">Giorno/ora/campo</button>
        <button type="button" onClick={() => openResultEntry(match.id)} className="rounded-2xl border border-amber-300/35 bg-amber-400/15 py-2.5 text-xs font-bold text-amber-100">Risultato e pagelle</button>
        <button type="button" onClick={() => setEditingCorrection((value) => !value)} className="rounded-2xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold text-white">Correggi presenze/gol</button>
      </div>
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
              <div key={member.uid} className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-2.5 py-2">
                <span className="min-w-0 flex-1 truncate text-xs font-bold text-white">{member.name}</span>
                <label className="flex items-center gap-1 text-[11px] text-slate-300"><input type="checkbox" checked={attendanceIn.includes(member.uid)} onChange={() => toggleAttendance(member.uid)} /> Confermato</label>
                <label className="flex items-center gap-1 text-[11px] text-slate-300"><input type="checkbox" disabled={!attendanceIn.includes(member.uid)} checked={playedIds.includes(member.uid)} onChange={() => togglePlayed(member.uid)} /> Giocato</label>
                <input aria-label={`Gol ${member.name}`} type="number" min={0} max={99} disabled={!playedIds.includes(member.uid)} value={goals[member.uid] ?? '0'} onChange={(e) => setGoals((current) => ({ ...current, [member.uid]: e.target.value }))} className="liquid-input w-14 px-2 py-1.5 text-center text-xs text-white disabled:opacity-40" />
              </div>
            ))}
          </div>
          <button type="button" disabled={busy} onClick={() => void handleAdminCorrectMatch(match.id, { attendanceIn, playedPlayerIds: playedIds, goalsByUser: Object.fromEntries(playedIds.map((id) => [id, Number(goals[id] ?? 0)])), score: { teamA: Number(teamA), teamB: Number(teamB) } }).then((ok) => { if (ok) setEditingCorrection(false); })} className="liquid-btn-emerald w-full rounded-2xl py-2.5 text-xs font-bold text-white disabled:opacity-50">Salva correzione admin</button>
        </div>
      )}
      {match.status !== 'scheduled' && (
        <div className="space-y-2 rounded-2xl border border-amber-300/25 bg-amber-400/10 p-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-amber-100">Pagelle solo admin</p>
            <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-extrabold text-amber-200">{duration}h</span>
          </div>
          <input type="range" min={3} max={12} step={1} value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="vote-slider w-full" aria-label={`Scadenza pagelle ${duration} ore`} />
          <div className="grid grid-cols-4 gap-1.5">{[3,6,9,12].map((hours) => <button key={hours} type="button" onClick={() => setDuration(hours)} className={`rounded-xl border py-1.5 text-[11px] font-extrabold ${duration === hours ? 'border-amber-300/60 bg-amber-400/25 text-amber-100' : 'border-white/10 text-slate-300'}`}>{hours}h</button>)}</div>
          {match.status === 'voting' && <button type="button" disabled={busy} onClick={() => void handleCloseVoting(match.id)} className="w-full rounded-2xl bg-amber-400 py-2.5 text-xs font-extrabold text-slate-950 disabled:opacity-50">Termina pagelle ora e rivela medie/MVP</button>}
          {match.status === 'completed' && <button type="button" disabled={busy} onClick={() => void handleAdminReopenVoting(match.id, duration)} className="w-full rounded-2xl border border-amber-300/40 bg-amber-400/15 py-2.5 text-xs font-bold text-amber-100 disabled:opacity-50">Riapri pagelle per {duration} ore</button>}
          <button type="button" disabled={busy} onClick={() => setConfirm('resetVotes')} className="w-full rounded-2xl border border-rose-400/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-100 disabled:opacity-50">Azzera voti e riapri {duration}h</button>
        </div>
      )}
      <button type="button" disabled={busy} onClick={() => setConfirm('delete')} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-100 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Elimina partita</button>
      {confirm && (
        <div className="space-y-2 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3" role="alert">
          <p className="text-xs font-bold text-rose-100">
            {confirm === 'delete' && 'Eliminare definitivamente partita, voti e pagelle?'}
            {confirm === 'resetVotes' && `Azzerare tutti i voti e riaprire le pagelle per ${duration} ore?`}
            {confirm === 'format' && `Cambiare formato in ${nextMatchMode(match.mode)}? Slot ed esterni verranno azzerati.`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setConfirm(null)} className="rounded-2xl border border-white/15 bg-white/10 py-2 text-xs font-bold text-white">Annulla</button>
            <button type="button" disabled={busy} onClick={() => {
              const action = confirm; setConfirm(null);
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

export function AdminSection() {
  const { isAdmin, allProfiles, sortedMatches } = useBrotherhood();
  const [tab, setTab] = useState<AdminTab>('members');
  if (!isAdmin) return null;
  return (
    <section className="liquid-glass rounded-[32px] p-5 space-y-4" aria-label="Sezione Admin">
      <div>
        <h3 className="flex items-center gap-2 text-base font-bold text-white"><ShieldCheck className="h-5 w-5 text-amber-300" /> Admin Domenico</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Gestisci membri, partite, pagelle e sondaggi. Creazione/eliminazione account Auth e cambio password altrui restano in Firebase Console: dal client non sono sicuri senza backend Admin SDK/Blaze.
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {([['members', 'Membri'], ['matches', 'Partite'], ['polls', 'Sondaggi']] as const).map(([value, label]) => (
          <button key={value} type="button" onClick={() => setTab(value)} className={`rounded-2xl border py-2.5 text-xs font-extrabold ${tab === value ? 'border-amber-300/60 bg-amber-400/25 text-amber-100' : 'border-white/10 bg-white/[0.04] text-slate-300'}`}>{label}</button>
        ))}
      </div>
      {tab === 'members' && (
        <div className="space-y-3">
          {allProfiles.length === 0 && <p className="text-xs text-slate-300">Nessun profilo caricato.</p>}
          {allProfiles.map((profile) => <MemberCard key={`${profile.uid}-${profile.name}-${profile.jerseyNumber}-${profile.favoriteRoles.join('-')}-${profile.suspended ? 's' : 'a'}`} profile={profile} />)}
        </div>
      )}
      {tab === 'matches' && (
        <div className="space-y-3">
          {sortedMatches.length === 0 && <p className="text-xs text-slate-300">Nessuna partita.</p>}
          {sortedMatches.map((match) => <MatchAdminCard key={`${match.id}-${match.status}-${match.isoDate}-${match.time}-${match.location}-${match.mode}`} match={match} />)}
        </div>
      )}
      {tab === 'polls' && <PollSection />}
    </section>
  );
}
