import { Bell, BellOff, BellRing, ChevronRight, LogOut, Send, ShieldCheck } from 'lucide-react';
import { useBrotherhood } from '../../app/useBrotherhood';
import { AvatarPicker } from '../../components/ui/AvatarPicker';
import { PlayerInsightsCard } from '../../components/ui/PlayerInsightsCard';
import { PlayerCard } from '../../components/ui/PlayerCard';
import { CardRatingEditor } from '../../components/ui/CardRatingEditor';
import { GoalkeeperStatsCard, MuroBadge } from '../../components/ui/GoalkeeperStatsCard';
import { AVATAR_GRADIENTS } from '../../domain/constants';
import { formatFantavoto } from '../../domain/fantavoto';
import { voteColorClass } from '../../domain/voteColor';

export function ProfileScreen() {
  const {
    authUser,
    isAdmin,
    profile,
    avatarPreview,
    avatarPresetId,
    avatarGradient,
    avatarClaims,
    avatarClaimOwnerNames,
    avatarClaimWarning,
    handleSelectAvatarPreset,
    handleSelectAvatarGradient,
    openProfileEditor,
    handleSignOut,
    pushStatus,
    pushLoading,
    handleEnablePush,
    handleDisablePush,
    handleTestPush,
    myStats,
    myInsights,
    friends,
    cardRatings,
    openAdminPanel,
  } = useBrotherhood();

  return (
            <div className="space-y-4">
              <div className="liquid-glass rounded-[32px] p-6 text-center">
                <div className="relative inline-block">
                  <div
                    className={`w-20 h-20 mx-auto rounded-full bg-gradient-to-br ${avatarGradient} flex items-center justify-center text-2xl font-extrabold text-white shadow-xl border-2 border-white/40 overflow-hidden`}
                  >
                    {avatarPreview ? (
                      <img
                        src={avatarPreview}
                        alt="Profilo"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (profile?.name || 'B')[0].toUpperCase()
                    )}
                  </div>
                </div>

                <h3 className="text-lg font-bold text-white mt-3">
                  #{profile?.jerseyNumber ?? '—'} {profile?.name || 'Membro Brotherhood'}
                </h3>
                <p className="text-xs text-emerald-300 font-medium">
                  Ruoli preferiti: {profile?.favoriteRoles.join(' • ') || 'Da impostare'}
                </p>
                <p className="text-[12px] text-slate-400 mt-0.5">{authUser?.email}</p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {isAdmin && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/50 bg-amber-400/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-amber-200">
                      <ShieldCheck className="h-3 w-3" /> Admin dell’app
                    </span>
                  )}
                  {profile?.isFixedGoalkeeper && (
                    <MuroBadge count={myStats.goalkeeper?.muroCount} />
                  )}
                </div>

                <div className="mt-4 text-left">
                  <PlayerCard
                    name={profile?.name || 'Membro Brotherhood'}
                    jerseyNumber={profile?.jerseyNumber ?? 0}
                    favoriteRoles={profile?.favoriteRoles ?? []}
                    color={avatarGradient}
                    avatarUrl={avatarPreview}
                    isFixedGoalkeeper={profile?.isFixedGoalkeeper}
                    ratings={cardRatings}
                    targetUid={authUser?.uid}
                  />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-3xl bg-black/25 border border-white/10 p-4">
                  <div>
                    <span className="block text-xl font-extrabold text-white">{myStats.presenze}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">Presenze</span>
                  </div>
                  <div>
                    <span className="block text-xl font-extrabold text-emerald-300">{myStats.gol}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">Gol</span>
                  </div>
                  <div>
                    <span className={`block text-xl font-extrabold ${voteColorClass(myStats.presenze > 0 ? myStats.mediaVoto : null)}`}>
                      {myStats.mediaVoto.toFixed(2)}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">Media Voto</span>
                  </div>
                  <div>
                    <span className={`block text-xl font-extrabold ${voteColorClass(myStats.presenze > 0 ? myStats.mediaFantavoto : null)}`}>
                      {formatFantavoto(myStats.mediaFantavoto)}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">Fantavoto</span>
                  </div>
                  <div>
                    <span className="block text-xl font-extrabold text-amber-200">{myStats.mvpCount}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">MVP</span>
                  </div>
                  <div>
                    <span className="block text-xl font-extrabold text-rose-300">{myStats.autogol}</span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">Autogol</span>
                  </div>
                </div>

                <div className="mt-3 text-left">
                  <PlayerInsightsCard insights={myInsights} />
                </div>
                {profile?.isFixedGoalkeeper && (
                  <div className="mt-3 text-left">
                    <GoalkeeperStatsCard stats={myStats.goalkeeper} playerName={profile.name} />
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 mt-4">
                  {AVATAR_GRADIENTS.map((gradient) => (
                    <button
                      key={gradient}
                      type="button"
                      aria-label="Scegli colore avatar"
                      onClick={() => handleSelectAvatarGradient(gradient)}
                      className={`w-5 h-5 rounded-full bg-gradient-to-br ${gradient} border ${!avatarPreview && avatarGradient === gradient ? 'border-white scale-125' : 'border-white/20 opacity-70'} transition-all`}
                    />
                  ))}
                </div>

                <div className="mt-5 text-left">
                  <AvatarPicker
                    selectedPresetId={avatarPresetId}
                    onSelect={handleSelectAvatarPreset}
                    claims={avatarClaims}
                    currentUserId={authUser?.uid}
                    ownerNames={avatarClaimOwnerNames}
                  />
                  {avatarClaimWarning && (
                    <p className="mt-2 rounded-2xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-center text-[12px] leading-relaxed text-amber-100">
                      {avatarClaimWarning}
                    </p>
                  )}
                </div>

                <div className="mt-5 space-y-2 text-left">
                  <h4 className="text-sm font-extrabold text-white">Valuta compagni</h4>
                  <p className="text-[11px] leading-relaxed text-slate-400">Parametri FIFA delle carte: movimento VEL/TIR/PAS/DRI/DIF/FIS, portieri TUF/PRE/RIN/RIF/VEL/POS. Vedi solo la tua valutazione; sulla carta compare la media aritmetica dei voti dei compagni.</p>
                  {friends.filter((player) => player.id !== authUser?.uid && !player.suspended).map((player) => (
                    <div key={player.id} className="space-y-1.5">
                      <p className="px-1 text-xs font-bold text-slate-200">#{player.jerseyNumber} {player.name}</p>
                      <CardRatingEditor target={player} compact />
                    </div>
                  ))}
                </div>

                <button
                  onClick={openProfileEditor}
                  className="mt-4 w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold transition-colors"
                >
                  Modifica Nome, Numero o Ruoli
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={openAdminPanel}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-[24px] border border-amber-300/50 bg-gradient-to-r from-amber-400/25 to-orange-500/20 px-4 py-3.5 text-sm font-extrabold text-amber-100 shadow-[0_14px_40px_rgba(245,158,11,0.18)] active:scale-[0.98]"
                  >
                    <ShieldCheck className="h-5 w-5" />
                    Pannello admin
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}

                <div className="mt-4 rounded-3xl bg-black/25 border border-white/10 p-4 text-left">
                  <div className="flex items-start gap-3">
                    <span className="liquid-glass-subtle w-10 h-10 rounded-2xl flex items-center justify-center shrink-0">
                      {pushStatus === 'subscribed' ? (
                        <BellRing className="w-5 h-5 text-emerald-300" />
                      ) : pushStatus === 'denied' || pushStatus === 'unsupported' ? (
                        <BellOff className="w-5 h-5 text-slate-300" />
                      ) : (
                        <Bell className="w-5 h-5 text-emerald-300" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-white">Notifiche</h4>
                      <p className="text-[12px] leading-relaxed text-slate-300/85 mt-0.5">
                        {pushStatus === 'subscribed' &&
                          'Attive per partite, modifiche ai confermati, sondaggi, passaggi in auto e pagelle aperte/chiuse.'}
                        {(pushStatus === 'default' || pushStatus === 'granted-unsubscribed') &&
                          'Avvisi mirati e senza spam: partite, sondaggi, richieste/risposte passaggio e pagelle.'}
                        {pushStatus === 'needs-install' &&
                          'Su iPhone aggiungi Flegrea Match alla schermata Home, aprila dall’icona e poi attiva le notifiche qui.'}
                        {pushStatus === 'denied' &&
                          'Bloccate sul dispositivo. Riattivale da Impostazioni iPhone > Notifiche > Flegrea Match.'}
                        {pushStatus === 'unsupported' &&
                          'Non supportate da questo browser o dispositivo. Su iPhone usa la PWA aggiunta alla schermata Home.'}
                      </p>
                    </div>
                  </div>

                  {pushStatus === 'subscribed' ? (
                    <div className="grid grid-cols-2 gap-2 mt-3">
                      <button
                        type="button"
                        disabled={pushLoading}
                        onClick={() => void handleTestPush()}
                        className="py-2.5 rounded-2xl bg-white/10 border border-white/15 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Prova
                      </button>
                      <button
                        type="button"
                        disabled={pushLoading}
                        onClick={() => void handleDisablePush()}
                        className="py-2.5 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-100 text-xs font-semibold disabled:opacity-50"
                      >
                        Disattiva
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        pushLoading || pushStatus === 'unsupported' || pushStatus === 'needs-install'
                      }
                      onClick={() => void handleEnablePush()}
                      className="liquid-btn-emerald mt-3 w-full py-3 rounded-2xl text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-45"
                    >
                      <Bell className="w-4 h-4" />
                      {pushLoading ? 'Attivazione…' : 'Attiva notifiche'}
                    </button>
                  )}
                </div>

                <button
                  onClick={() => void handleSignOut()}
                  className="mt-2.5 w-full py-3 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-rose-500/30 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Disconnetti e torna al Login</span>
                </button>
              </div>
            </div>
  );
}
