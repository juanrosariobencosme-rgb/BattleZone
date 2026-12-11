import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Flame,
  LogOut,
  Mic,
  MicOff,
  Radio,
  Share2,
  Shield,
  Skull,
  Swords,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getMapDef } from '../shared/maps';
import { GRENADE_LIST, MELEE_LIST, MELEES, PISTOL_WEAPONS, PRIMARY_WEAPONS, WEAPONS } from '../shared/weapons';
import type {
  ChatMessage,
  GrenadeId,
  KillFeedItem,
  LoadoutSlot,
  MapId,
  MeleeStyle,
  PistolId,
  PlayerProfile,
  PrimaryWeaponId,
  RoomStatePayload,
  Team,
} from '../shared/types';
import type { VoiceMode } from '../game/VoiceManager';

export interface LocalHudState {
  ammo: number;
  magSize: number;
  reloading: boolean;
  ads: boolean;
  sprinting: boolean;
  crouching: boolean;
  sliding: boolean;
  spread: number;
  pointerLocked: boolean;
  grenadeCooldownPct: number;
  lootChestNearby: boolean;
}

export interface KillBannerInfo {
  victimName: string;
  headshot: boolean;
  coinsEarned: number;
}

const WeaponGlyph: React.FC<{ weaponId: string }> = ({ weaponId }) => (
  <svg viewBox="0 0 42 24" className="h-5 w-8" aria-hidden="true">
    {weaponId === 'knife' ? (
      <>
        <path d="M9 15 L31 4 L34 7 L18 17 Z" fill="currentColor" />
        <rect x="5" y="14" width="12" height="4" rx="2" fill="#64748b" />
      </>
    ) : (
      <>
        <rect x="5" y="8" width="25" height="7" rx="2" fill="currentColor" />
        <rect x="28" y="10" width="11" height="3" fill="#94a3b8" />
        <path d="M12 15 L16 15 L14 22 L9 22 Z" fill="#64748b" />
        {weaponId.includes('sniper') || weaponId.includes('rail') ? (
          <rect x="15" y="5" width="9" height="3" rx="1" fill="#94a3b8" />
        ) : null}
      </>
    )}
  </svg>
);

interface GameHUDProps {
  profile: PlayerProfile;
  activeSlot: LoadoutSlot;
  localPlayerId: string;
  localTeam: Team;
  roomState: RoomStatePayload;
  hud: LocalHudState;
  pingMs: number;
  killFeed: KillFeedItem[];
  killBanner: KillBannerInfo | null;
  chatMessages: ChatMessage[];
  chatOpen: boolean;
  scoreboardOpen: boolean;
  loadoutOpen: boolean;
  hitmarker: { active: boolean; headshot: boolean };
  damageFlash: boolean;
  flashAlpha: number;
  empSlowed: boolean;
  mutedPeers: Set<string>;
  onCloseChat: () => void;
  onSendChat: (channel: 'global' | 'room', text: string) => void;
  onSelectSlot: (slot: LoadoutSlot) => void;
  onSelectPrimary: (id: PrimaryWeaponId) => void;
  onSelectPistol: (id: PistolId) => void;
  onSelectMeleeStyle: (style: MeleeStyle) => void;
  onSelectGrenade: (grenadeId: GrenadeId) => void;
  onVoteMap: (mapId: MapId) => void;
  onTogglePeerMute: (peerId: string) => void;
  onChangeVoiceMode: (mode: VoiceMode) => void;
  onToggleMasterMute: () => void;
  onChangeSensitivity: (sens: number) => void;
  onRequestPointerLock: () => void;
  onCloseLoadout: () => void;
  onOpenLoadout: () => void;
  onCopyInvite: () => Promise<boolean>;
  onLeaveRoom: () => void;
  onStartRoom: () => void;
  onChangeTeam: () => void;
  onTouchMovement: (x: number, z: number) => void;
  onTouchFire: (held: boolean) => void;
  onTouchAds: (held: boolean) => void;
  onTouchJump: () => void;
  onTouchCrouch: (held: boolean) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  profile,
  activeSlot,
  localPlayerId,
  localTeam,
  roomState,
  hud,
  pingMs,
  killFeed,
  killBanner,
  chatMessages,
  chatOpen,
  scoreboardOpen,
  loadoutOpen,
  hitmarker,
  damageFlash,
  flashAlpha,
  empSlowed,
  mutedPeers,
  onCloseChat,
  onSendChat,
  onSelectSlot,
  onSelectPrimary,
  onSelectPistol,
  onSelectMeleeStyle,
  onSelectGrenade,
  onVoteMap,
  onTogglePeerMute,
  onChangeVoiceMode,
  onToggleMasterMute,
  onChangeSensitivity,
  onRequestPointerLock,
  onCloseLoadout,
  onOpenLoadout,
  onCopyInvite,
  onLeaveRoom,
  onStartRoom,
  onChangeTeam,
  onTouchMovement,
  onTouchFire,
  onTouchAds,
  onTouchJump,
  onTouchCrouch,
}) => {
  const [chatChannel, setChatChannel] = useState<'global' | 'room'>('global');
  const [chatText, setChatText] = useState('');
  const [chatVisible, setChatVisible] = useState(false);
  const [myVote, setMyVote] = useState<MapId | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const isTouchDevice =
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const chatInputRef = useRef<HTMLInputElement>(null);

  const handleCopyInviteClick = async () => {
    const ok = await onCopyInvite();
    if (ok) {
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2000);
    }
  };

  const localPlayer = roomState.players.find((p) => p.id === localPlayerId);
  const hp = localPlayer?.hp ?? 100;
  const alive = localPlayer?.alive ?? true;
  const mapDef = getMapDef(roomState.mapId);

  const activeWeaponId =
    activeSlot === 1 ? profile.selectedPrimary : activeSlot === 2 ? profile.selectedPistol : 'knife';
  const activeWeapon = WEAPONS[activeWeaponId];

  useEffect(() => {
    if (chatMessages.length === 0 && !chatOpen) return;
    setChatVisible(true);
    if (chatOpen) return;
    const t = window.setTimeout(() => setChatVisible(false), 6000);
    return () => window.clearTimeout(t);
  }, [chatMessages, chatOpen]);

  useEffect(() => {
    if (chatOpen) {
      window.setTimeout(() => chatInputRef.current?.focus(), 20);
    }
  }, [chatOpen]);

  useEffect(() => {
    if (roomState.phase === 'playing') {
      setMyVote(null);
    }
  }, [roomState.phase]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const speakingPlayers = roomState.players.filter((p) => p.speaking);
  const gapPx = Math.round(4 + hud.spread * 240);
  const showSniperScope = Boolean(activeWeapon.hasScope) && hud.ads && alive;
  const activeMelee = MELEES[profile.appearance.meleeStyle ?? 'tactical'];

  const alphaPlayers = roomState.players
    .filter((p) => roomState.mode === 'ffa' || p.team === 'A')
    .sort((a, b) => b.kills - a.kills);
  const omegaPlayers =
    roomState.mode === 'ffa'
      ? []
      : roomState.players.filter((p) => p.team === 'B').sort((a, b) => b.kills - a.kills);

  const ammoPct = activeWeapon.isMelee ? 100 : Math.max(0, Math.min(100, (hud.ammo / hud.magSize) * 100));

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chatText.trim()) {
      onSendChat(chatChannel, chatText.trim());
      setChatText('');
    }
    onCloseChat();
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none select-none">
      {/* Flashbang Screen Overlay */}
      {flashAlpha > 0.01 && (
        <div
          className="fixed inset-0 z-40 pointer-events-none bg-white"
          style={{ opacity: Math.min(0.95, flashAlpha) }}
        />
      )}

      {/* Damage Vignette */}
      {damageFlash && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 110px 34px rgba(239, 68, 68, 0.62)',
          }}
        />
      )}

      {(localPlayer?.spawnProtectionRemainingMs ?? 0) > 0 && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 rounded-lg border border-cyan-300/50 bg-slate-950/85 px-3 py-1.5 text-xs font-bold text-cyan-200 shadow-lg">
          PROTECCIÓN DE APARICIÓN · {Math.ceil((localPlayer?.spawnProtectionRemainingMs ?? 0) / 1000)}s
        </div>
      )}

      {hud.lootChestNearby && alive && roomState.phase === 'playing' && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 rounded-xl border-2 border-amber-300/80 bg-slate-950/95 px-4 py-2 text-center shadow-[0_0_28px_rgba(245,158,11,.35)]">
          <div className="font-display text-sm font-extrabold tracking-wider text-amber-300">COFRE LEGENDARIO</div>
          <div className="mt-0.5 text-[11px] font-bold text-white">Presiona E · Chance 5% de Eclipse-X</div>
        </div>
      )}

      {roomState.phase === 'waiting' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 pointer-events-auto">
          <div className="w-full max-w-lg rounded-2xl border border-cyan-400/40 bg-[#080d1a] p-6 text-center shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-cyan-300">Sala de espera</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold text-white">{roomState.roomName}</h2>
            <p className="mt-2 text-sm text-slate-300">
              {roomState.mode === 'ffa' ? 'Todos contra todos' : roomState.mode} · {mapDef.name}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {roomState.players.filter((p) => !p.isBot).length} jugador(es) conectado(s)
            </p>
            <div className="mt-4 max-h-40 space-y-1 overflow-y-auto text-left">
              {roomState.players
                .filter((p) => !p.isBot)
                .map((p) => (
                  <div key={p.id} className="rounded bg-slate-900 px-3 py-2 text-sm text-slate-200">
                    {p.name}
                    {p.id === roomState.ownerPlayerId && <span className="ml-2 text-amber-300">Creador</span>}
                    {roomState.mode !== 'ffa' && (
                      <span className="float-right text-slate-400">Equipo {p.team === 'A' ? 'Alpha' : 'Omega'}</span>
                    )}
                  </div>
                ))}
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {roomState.mode !== 'ffa' && (
                <button
                  type="button"
                  onClick={onChangeTeam}
                  className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-bold text-white"
                >
                  Cambiar de bando
                </button>
              )}
              {roomState.ownerPlayerId === localPlayerId ? (
                <button
                  type="button"
                  onClick={onStartRoom}
                  className="rounded-lg bg-cyan-400 px-5 py-2 text-sm font-extrabold text-slate-950"
                >
                  Iniciar partida
                </button>
              ) : (
                <span className="self-center text-sm text-amber-300">Esperando a que el creador inicie</span>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-bold text-slate-300"
              >
                Salir de la sala
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sniper Telescopic Scope */}
      {showSniperScope && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background: 'radial-gradient(circle at center, transparent 25%, rgba(2, 6, 23, 0.97) 26%)',
            }}
          />
          <div className="absolute w-screen h-[1px] bg-slate-950/90" />
          <div className="absolute h-screen w-[1px] bg-slate-950/90" />
          <div className="absolute w-2 h-2 rounded-full bg-red-500" />
        </div>
      )}

      {/* Dynamic Crosshair & Hitmarker */}
      {alive && !showSniperScope && roomState.phase === 'playing' && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative flex items-center justify-center">
            {activeWeapon.isMelee ? (
              <div
                className="w-2.5 h-2.5 rounded-full border-2"
                style={{ borderColor: profile.reticle.color }}
              />
            ) : (
              <>
                {profile.reticle.style === 'dot' && (
                  <div
                    className="rounded-full"
                    style={{
                      width: Math.max(4, profile.reticle.size * 0.45),
                      height: Math.max(4, profile.reticle.size * 0.45),
                      backgroundColor: profile.reticle.color,
                    }}
                  />
                )}
                {profile.reticle.style === 'circle' && (
                  <div
                    className="rounded-full border-2"
                    style={{
                      width: profile.reticle.size * 1.6 + gapPx,
                      height: profile.reticle.size * 1.6 + gapPx,
                      borderColor: profile.reticle.color,
                    }}
                  />
                )}
                {(profile.reticle.style === 'cross' || profile.reticle.style === 'tactical') && (
                  <>
                    <div
                      className="absolute"
                      style={{
                        width: 2,
                        height: profile.reticle.size,
                        backgroundColor: profile.reticle.color,
                        transform: `translateY(-${gapPx + profile.reticle.size / 2}px)`,
                      }}
                    />
                    <div
                      className="absolute"
                      style={{
                        width: 2,
                        height: profile.reticle.size,
                        backgroundColor: profile.reticle.color,
                        transform: `translateY(${gapPx + profile.reticle.size / 2}px)`,
                      }}
                    />
                    <div
                      className="absolute"
                      style={{
                        width: profile.reticle.size,
                        height: 2,
                        backgroundColor: profile.reticle.color,
                        transform: `translateX(-${gapPx + profile.reticle.size / 2}px)`,
                      }}
                    />
                    <div
                      className="absolute"
                      style={{
                        width: profile.reticle.size,
                        height: 2,
                        backgroundColor: profile.reticle.color,
                        transform: `translateX(${gapPx + profile.reticle.size / 2}px)`,
                      }}
                    />
                    {profile.reticle.style === 'tactical' && (
                      <div
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: profile.reticle.color }}
                      />
                    )}
                  </>
                )}
              </>
            )}

            {hitmarker.active && (
              <div className="absolute w-7 h-7 flex items-center justify-center">
                <div
                  className="absolute w-5 h-[2.5px] rotate-45"
                  style={{ backgroundColor: hitmarker.headshot ? '#ef4444' : '#ffffff' }}
                />
                <div
                  className="absolute w-5 h-[2.5px] -rotate-45"
                  style={{ backgroundColor: hitmarker.headshot ? '#ef4444' : '#ffffff' }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tactical Slide / EMP Slow Indicator */}
      {empSlowed && alive && roomState.phase === 'playing' && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-lg bg-cyan-950/95 border-2 border-cyan-400 text-cyan-200 font-display text-xs font-extrabold tracking-widest shadow-lg">
          RALENTIZADO EMP · MOVILIDAD REDUCIDA
        </div>
      )}
      {hud.sliding && alive && roomState.phase === 'playing' && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-lg bg-[#070b14]/92 border-2 border-cyan-400 text-cyan-300 font-display text-xs font-extrabold tracking-widest shadow-lg">
          DESLIZANDO · SALTO IMPULSO [ESPACIO]
        </div>
      )}

      {/* Kill Confirmation Banner (Bottom-Center) */}
      {killBanner && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 flex items-center gap-2.5 px-4 py-2 rounded-xl bg-[#070b14]/94 border-2 border-amber-400/70 shadow-xl">
          <Skull className={`w-4 h-4 ${killBanner.headshot ? 'text-red-400' : 'text-amber-400'}`} />
          <span className="font-display text-sm font-extrabold text-white tracking-wide">
            {killBanner.headshot ? 'HEADSHOT · ' : ''}ELIMINASTE A {killBanner.victimName.toUpperCase()}
          </span>
          <span className="font-mono-num text-xs font-bold text-amber-300">+{killBanner.coinsEarned} COINS</span>
        </div>
      )}

      {/* Top-Left Tactical Radar Minimap */}
      <div className="fixed top-4 left-4 w-40 h-32 rounded-xl bg-[#070b14]/90 border-2 border-slate-700/80 p-1.5 shadow-lg">
        <div className="relative w-full h-full bg-slate-900/95 rounded-lg overflow-hidden">
          {mapDef.blocks.map((b, i) => {
            const left = ((b.x - b.w / 2 + mapDef.bounds.halfX) / (mapDef.bounds.halfX * 2)) * 100;
            const top = ((b.z - b.d / 2 + mapDef.bounds.halfZ) / (mapDef.bounds.halfZ * 2)) * 100;
            const width = (b.w / (mapDef.bounds.halfX * 2)) * 100;
            const height = (b.d / (mapDef.bounds.halfZ * 2)) * 100;
            return (
              <div
                key={i}
                className={
                  b.kind === 'ramp'
                    ? 'absolute bg-amber-400/40'
                    : b.kind === 'platform'
                      ? 'absolute bg-cyan-400/35'
                      : 'absolute bg-slate-600/70'
                }
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  width: `${Math.max(2, width)}%`,
                  height: `${Math.max(2, height)}%`,
                }}
              />
            );
          })}
          {roomState.players.map((p) => {
            if (!p.alive) return null;
            const px = ((p.x + mapDef.bounds.halfX) / (mapDef.bounds.halfX * 2)) * 100;
            const pz = ((p.z + mapDef.bounds.halfZ) / (mapDef.bounds.halfZ * 2)) * 100;
            const isMe = p.id === localPlayerId;
            if (p.team !== localTeam && !isMe) return null;
            return (
              <div
                key={p.id}
                className="absolute w-2.5 h-2.5 rounded-full -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${Math.max(4, Math.min(96, px))}%`,
                  top: `${Math.max(4, Math.min(96, pz))}%`,
                  backgroundColor: isMe ? '#f8fafc' : '#22d3ee',
                  border: isMe ? '2px solid #f59e0b' : 'none',
                }}
              />
            );
          })}
          <span className="absolute bottom-1 left-1.5 text-[10px] font-bold text-slate-200 bg-slate-950/85 px-1 rounded truncate max-w-[90%]">
            {mapDef.name}
          </span>
        </div>
      </div>

      {/* Top-Center Esports Scoreboard Strip */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex items-center rounded-xl bg-[#070b14]/92 border-2 border-slate-700/80 overflow-hidden shadow-xl">
        <div className="flex items-center gap-2.5 px-4 py-2 bg-cyan-500/18 border-r border-slate-800">
          <span className="font-display text-xs font-extrabold text-cyan-400 tracking-wider">ALPHA</span>
          <span className="font-mono-num text-xl font-extrabold text-white">{roomState.scoreA}</span>
        </div>

        <div className="px-4 py-1.5 text-center">
          <div className="font-mono-num text-base font-extrabold text-amber-400">
            {formatTime(roomState.timeRemainingSec)}
          </div>
          <div className="text-[10px] text-slate-400 font-mono-num">
            META {roomState.scoreLimit} · {pingMs}ms
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-4 py-2 bg-orange-500/18 border-l border-slate-800">
          <span className="font-mono-num text-xl font-extrabold text-white">{roomState.scoreB}</span>
          <span className="font-display text-xs font-extrabold text-orange-400 tracking-wider">OMEGA</span>
        </div>
      </div>

      {/* Top-Right Kill Feed & Active Voice Speakers */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2 max-w-xs">
        {speakingPlayers.length > 0 && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-950/92 border border-emerald-500/50 text-xs text-emerald-300">
            <Radio className="w-3.5 h-3.5" />
            <span className="truncate max-w-[200px]">
              Hablando: {speakingPlayers.map((s) => s.name).join(', ')}
            </span>
          </div>
        )}

        <div className="flex flex-col items-end gap-1">
          {killFeed.slice(-5).map((kf) => (
            <div
              key={kf.id}
              className="px-2.5 py-1 rounded-md bg-[#070b14]/90 border border-slate-800 text-xs flex items-center gap-1.5 shadow"
            >
              <span className={kf.killerTeam === 'A' ? 'text-cyan-400 font-bold' : 'text-orange-400 font-bold'}>
                {kf.killerName}
              </span>
              <span className="text-slate-400 text-[11px]">
                [{kf.weaponLabel}{kf.headshot ? ' · HS' : ''}]
              </span>
              <span className={kf.victimTeam === 'A' ? 'text-cyan-400 font-bold' : 'text-orange-400 font-bold'}>
                {kf.victimName}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom-Left Armored HP, Strike Coins & Voice/Audio */}
      <div className="fixed bottom-4 left-4 flex flex-col gap-2 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            onClick={() =>
              onChangeVoiceMode(
                profile.voiceMode === 'ptt' ? 'open' : profile.voiceMode === 'open' ? 'muted' : 'ptt'
              )
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
              profile.voiceMode === 'muted'
                ? 'bg-[#070b14]/92 border-slate-700 text-slate-400'
                : 'bg-[#070b14]/92 border-cyan-500/50 text-cyan-300'
            }`}
          >
            {profile.voiceMode === 'muted' ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            {profile.voiceMode === 'ptt'
              ? 'Voz: Push-to-Talk (V)'
              : profile.voiceMode === 'open'
                ? 'Voz: Mic Abierto'
                : 'Voz: Silenciada'}
          </button>

          <button
            onClick={onToggleMasterMute}
            className="p-1.5 rounded-lg bg-[#070b14]/92 border border-slate-700 text-slate-300 hover:text-white"
            aria-label="Silenciar audio"
          >
            {profile.masterMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenLoadout}
            className="px-2.5 py-1.5 rounded-lg bg-[#070b14]/92 border border-cyan-500/45 text-xs font-bold text-cyan-200 hover:border-cyan-400"
          >
            Cambiar Armas (B)
          </button>
        </div>

        <div className="flex items-center gap-3.5 px-4 py-2.5 rounded-xl bg-[#070b14]/92 border-2 border-slate-700/80 shadow-lg">
          <div className="w-44">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-bold text-slate-300 flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-emerald-400" /> HP
              </span>
              <span className="font-mono-num font-extrabold text-white text-sm">{hp}</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${Math.max(0, Math.min(100, hp))}%`,
                  backgroundColor: hp > 50 ? '#10b981' : hp > 25 ? '#f59e0b' : '#ef4444',
                }}
              />
            </div>
          </div>

          <div className="pl-3.5 border-l border-slate-800 flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="font-mono-num text-sm font-bold text-amber-300">{profile.coins}</span>
          </div>
        </div>
      </div>

      {/* Bottom-Right Rivals 4-Slot Bar & Ammo Readout */}
      <div className="fixed bottom-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            onClick={() => onSelectSlot(1)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition-all ${
              activeSlot === 1
                ? 'bg-cyan-400/25 border-cyan-400 text-white shadow'
                : 'bg-[#070b14]/90 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <WeaponGlyph weaponId={profile.selectedPrimary} />
            1 · {WEAPONS[profile.selectedPrimary].shortName}
          </button>

          <button
            onClick={() => onSelectSlot(2)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition-all ${
              activeSlot === 2
                ? 'bg-cyan-400/25 border-cyan-400 text-white shadow'
                : 'bg-[#070b14]/90 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <WeaponGlyph weaponId={profile.selectedPistol} />
            2 · {WEAPONS[profile.selectedPistol].shortName}
          </button>

          <button
            onClick={() => onSelectSlot(3)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border flex items-center gap-1 transition-all ${
              activeSlot === 3
                ? 'bg-emerald-400/25 border-emerald-400 text-white shadow'
                : 'bg-[#070b14]/90 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            <WeaponGlyph weaponId="knife" />
            3 · {activeMelee.shortName}
          </button>

          <div
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border flex items-center gap-1 ${
              hud.grenadeCooldownPct >= 1
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-[#070b14]/90 border-slate-800 text-slate-500'
            }`}
          >
            <Flame className="w-3 h-3" />
            4/G · {GRENADE_LIST.find((g) => g.id === profile.selectedGrenade)?.shortName}
          </div>

          {isTouchDevice && alive && roomState.phase === 'playing' && (
            <div className="fixed inset-x-0 bottom-3 z-40 flex items-end justify-between px-3 pointer-events-none">
              <div className="grid grid-cols-3 gap-1 pointer-events-auto">
                <span />
                <button
                  type="button"
                  onPointerDown={() => onTouchMovement(0, 1)}
                  onPointerUp={() => onTouchMovement(0, 0)}
                  onPointerCancel={() => onTouchMovement(0, 0)}
                  className="h-12 w-12 rounded-xl border border-cyan-300/40 bg-slate-950/80 text-xl text-white"
                >
                  ▲
                </button>
                <span />
                <button
                  type="button"
                  onPointerDown={() => onTouchMovement(-1, 0)}
                  onPointerUp={() => onTouchMovement(0, 0)}
                  onPointerCancel={() => onTouchMovement(0, 0)}
                  className="h-12 w-12 rounded-xl border border-cyan-300/40 bg-slate-950/80 text-xl text-white"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onPointerDown={() => onTouchMovement(0, -1)}
                  onPointerUp={() => onTouchMovement(0, 0)}
                  onPointerCancel={() => onTouchMovement(0, 0)}
                  className="h-12 w-12 rounded-xl border border-cyan-300/40 bg-slate-950/80 text-xl text-white"
                >
                  ▼
                </button>
                <button
                  type="button"
                  onPointerDown={() => onTouchMovement(1, 0)}
                  onPointerUp={() => onTouchMovement(0, 0)}
                  onPointerCancel={() => onTouchMovement(0, 0)}
                  className="h-12 w-12 rounded-xl border border-cyan-300/40 bg-slate-950/80 text-xl text-white"
                >
                  ▶
                </button>
              </div>
              <div className="flex items-end gap-2 pointer-events-auto">
                <button
                  type="button"
                  onPointerDown={() => onTouchCrouch(true)}
                  onPointerUp={() => onTouchCrouch(false)}
                  className="h-11 rounded-xl border border-slate-500 bg-slate-950/85 px-3 text-xs font-bold text-white"
                >
                  Agachar
                </button>
                <button
                  type="button"
                  onClick={onTouchJump}
                  className="h-11 rounded-xl border border-slate-500 bg-slate-950/85 px-3 text-xs font-bold text-white"
                >
                  Saltar
                </button>
                <button
                  type="button"
                  onPointerDown={() => onTouchAds(true)}
                  onPointerUp={() => onTouchAds(false)}
                  className="h-14 rounded-xl border border-cyan-400/50 bg-cyan-950/85 px-4 text-xs font-bold text-cyan-200"
                >
                  ADS
                </button>
                <button
                  type="button"
                  onPointerDown={() => onTouchFire(true)}
                  onPointerUp={() => onTouchFire(false)}
                  onPointerCancel={() => onTouchFire(false)}
                  className="h-16 w-16 rounded-full border-2 border-amber-300 bg-amber-500/85 text-sm font-extrabold text-slate-950"
                >
                  Fuego
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 rounded-xl bg-[#070b14]/92 border-2 border-slate-700/80 min-w-[230px] shadow-lg">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-xs font-extrabold text-cyan-300 uppercase">
              {activeWeapon.isMelee ? activeMelee.shortName : activeWeapon.shortName}
            </span>
            {activeWeapon.isMelee ? (
              <span className="font-mono-num text-sm font-bold text-amber-300">
                ∞ · CORTE IZQ / PESADO DER
              </span>
            ) : hud.reloading ? (
              <span className="font-display text-base font-bold text-amber-400">RECARGANDO...</span>
            ) : (
              <span className="font-mono-num text-2xl font-extrabold text-white">
                {hud.ammo} <span className="text-xs text-slate-400">/ {hud.magSize}</span>
              </span>
            )}
          </div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden mt-1.5">
            <div className="h-full bg-cyan-400 transition-all duration-100" style={{ width: `${ammoPct}%` }} />
          </div>
        </div>
      </div>

      {/* Auto-Hiding Text Chat */}
      {(chatVisible || chatOpen) && (
        <div className="fixed bottom-28 left-4 w-80 pointer-events-auto">
          <div className="rounded-xl bg-[#070b14]/90 border border-slate-800 p-2.5 space-y-1.5 shadow-lg">
            <div className="max-h-32 overflow-y-auto space-y-1 text-xs">
              {chatMessages.slice(-8).map((m) => (
                <div key={m.id} className="leading-snug break-words">
                  {m.channel === 'room' && <span className="text-cyan-400 font-semibold">[SALA] </span>}
                  <span
                    className={
                      m.senderTeam === 'SYSTEM'
                        ? 'text-amber-300 font-semibold'
                        : m.senderTeam === 'A'
                          ? 'text-cyan-300 font-semibold'
                          : 'text-orange-300 font-semibold'
                    }
                  >
                    {m.senderName}:{' '}
                  </span>
                  <span className="text-slate-200">{m.text}</span>
                </div>
              ))}
            </div>

            {chatOpen && (
              <form onSubmit={handleChatSubmit} className="flex items-center gap-1.5 pt-1 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setChatChannel(chatChannel === 'global' ? 'room' : 'global')}
                  className="px-2 py-1 rounded bg-slate-800 text-[11px] font-semibold text-cyan-300 shrink-0"
                >
                  {chatChannel === 'global' ? 'Global' : 'Sala'}
                </button>
                <input
                  ref={chatInputRef}
                  type="text"
                  maxLength={140}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      onCloseChat();
                    }
                  }}
                  placeholder="Escribe un mensaje..."
                  className="flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </form>
            )}
          </div>
        </div>
      )}

      {/* Respawn & Instant Weapon Swap Panel when Eliminated */}
      {!alive && roomState.phase === 'playing' && !loadoutOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center pointer-events-auto bg-slate-950/55 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#070b14]/96 border-2 border-red-500/60 p-5 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <div className="font-display text-xl font-extrabold text-red-400">ELIMINADO</div>
                <div className="text-xs text-slate-300">
                  Cambia tus armas ahora antes de reaparecer (o presiona B en cualquier momento)
                </div>
              </div>
              <button
                onClick={onOpenLoadout}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-cyan-300"
              >
                Ajustes (B)
              </button>
            </div>

            <div>
              <div className="text-[11px] font-bold text-cyan-300 uppercase mb-1.5">1 · Arma Principal</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRIMARY_WEAPONS.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => onSelectPrimary(w.id as PrimaryWeaponId)}
                    className={`p-2 rounded-lg border text-left text-xs font-bold transition-colors ${
                      profile.selectedPrimary === w.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="truncate">{w.shortName}</div>
                    <div className="text-[10px] font-normal text-slate-400 truncate">{w.category}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-bold text-cyan-300 uppercase mb-1.5">2 · Pistola</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PISTOL_WEAPONS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => onSelectPistol(p.id as PistolId)}
                      className={`p-2 rounded-lg border text-left text-xs font-bold transition-colors ${
                        profile.selectedPistol === p.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="truncate">{p.shortName}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-bold text-amber-300 uppercase mb-1.5">4 · Granada</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {GRENADE_LIST.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => onSelectGrenade(g.id as GrenadeId)}
                      className={`p-2 rounded-lg border text-center text-xs font-bold transition-colors ${
                        profile.selectedGrenade === g.id
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {g.shortName}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold text-emerald-300 uppercase mb-1.5">3 · Armas Blancas</div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {MELEE_LIST.map((m) => {
                  const selected = (profile.appearance.meleeStyle ?? 'tactical') === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => onSelectMeleeStyle(m.id as MeleeStyle)}
                      className={`p-2 rounded-lg border text-left text-[11px] font-bold transition-colors ${
                        selected
                          ? 'bg-emerald-500/20 border-emerald-400 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                        <span className="truncate">{m.shortName}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Click-to-Lock Prompt */}
      {!hud.pointerLocked &&
        alive &&
        !loadoutOpen &&
        !chatOpen &&
        !scoreboardOpen &&
        roomState.phase === 'playing' && (
          <div className="fixed inset-0 flex items-center justify-center pointer-events-auto">
            <div className="rounded-2xl bg-[#070b14]/94 border-2 border-cyan-500/45 p-6 text-center max-w-md space-y-4 shadow-2xl">
              <h3 className="font-display text-xl font-extrabold text-white">LISTO PARA EL COMBATE</h3>
              <p className="text-xs text-slate-300">
                1 Principal · 2 Pistola · 3 Cuchillo · 4/G Granada · C Deslizar · B Cambiar Armas · F Inspeccionar · V Voz · Tab Marcador
              </p>
              <div className="flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  onClick={onRequestPointerLock}
                  className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-display font-extrabold text-sm"
                >
                  ENTRAR AL COMBATE
                </button>
                <button
                  onClick={onOpenLoadout}
                  className="px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs"
                >
                  Armas (B)
                </button>
                <button
                  onClick={handleCopyInviteClick}
                  className={`px-3.5 py-2.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    inviteCopied
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-slate-900 hover:bg-slate-800 border-cyan-500/40 text-cyan-300'
                  }`}
                >
                  {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  {inviteCopied ? '¡Link Copiado!' : 'Invitar Amigos'}
                </button>
                <button
                  onClick={onLeaveRoom}
                  className="px-3 py-2.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-semibold flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Salir
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Loadout & Quick Pause Modal (B) */}
      {loadoutOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/90 p-4 pointer-events-auto">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-cyan-500/35 bg-[#080d1a] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">Equipamiento Rivals (B)</h3>
                <p className="text-xs text-slate-400">
                  Cambia tu Principal, Pistola, Arma Blanca o Granada en cualquier momento
                </p>
              </div>
              <button
                onClick={onCloseLoadout}
                className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-extrabold"
              >
                Volver al Combate
              </button>
            </div>

            <div>
              <div className="text-xs font-bold text-cyan-300 uppercase mb-2">1 · Arma Principal ({PRIMARY_WEAPONS.length})</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRIMARY_WEAPONS.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => onSelectPrimary(w.id as PrimaryWeaponId)}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      profile.selectedPrimary === w.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="font-display text-sm font-bold truncate">{w.shortName}</div>
                    <div className="text-[11px] text-slate-400 truncate">{w.category}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-bold text-cyan-300 uppercase mb-2">2 · Pistola Secundaria</div>
                <div className="grid grid-cols-3 gap-2">
                  {PISTOL_WEAPONS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => onSelectPistol(p.id as PistolId)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        profile.selectedPistol === p.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-display text-xs font-bold truncate">{p.shortName}</div>
                      <div className="text-[10px] text-slate-400 truncate">{p.category}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-amber-300 uppercase mb-2">4 / G · Granada</div>
                <div className="grid grid-cols-3 gap-2">
                  {GRENADE_LIST.map((g) => (
                    <button
                      key={g.id}
                      title={g.description}
                      onClick={() => onSelectGrenade(g.id as GrenadeId)}
                      className={`p-2.5 rounded-lg border text-center transition-colors ${
                        profile.selectedGrenade === g.id
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="font-display text-xs font-bold">{g.shortName}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-emerald-300 uppercase mb-2">3 · Armas Blancas ({MELEE_LIST.length})</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {MELEE_LIST.map((m) => {
                  const selected = (profile.appearance.meleeStyle ?? 'tactical') === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => onSelectMeleeStyle(m.id as MeleeStyle)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        selected
                          ? 'bg-emerald-500/20 border-emerald-400 text-white'
                          : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                        <span className="font-display text-xs font-bold truncate">{m.shortName}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{m.category}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-800">
              <div className="flex-1">
                <label className="block text-xs text-slate-300 mb-1">
                  Sensibilidad de Ratón: <span className="font-mono-num">{profile.sensitivity.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0.3}
                  max={2.5}
                  step={0.05}
                  value={profile.sensitivity}
                  onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleCopyInviteClick}
                  className={`px-3.5 py-2 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    inviteCopied
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-slate-900 hover:bg-slate-800 border-cyan-500/40 text-cyan-300'
                  }`}
                >
                  {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  {inviteCopied ? '¡Link Copiado!' : 'Invitar Amigos'}
                </button>
                <button
                  onClick={onLeaveRoom}
                  className="px-4 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-xs font-semibold flex items-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" /> Abandonar Sala
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab Scoreboard */}
      {scoreboardOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 pointer-events-auto">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-700 bg-[#080d1a] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 gap-3 flex-wrap">
              <div>
                <h3 className="font-display text-lg font-bold text-white">{roomState.roomName}</h3>
                <p className="text-xs text-slate-400">
                  Modo {roomState.mode} · Mapa {mapDef.name} · Mantén Tab para ver marcador
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleCopyInviteClick}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    inviteCopied
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-slate-900 hover:bg-slate-800 border-cyan-500/40 text-cyan-300'
                  }`}
                >
                  {inviteCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  {inviteCopied ? '¡Link Copiado!' : 'Invitar'}
                </button>
                <span className="font-mono-num text-sm font-bold text-amber-400">
                  {roomState.mode === 'ffa'
                    ? `Límite ${roomState.scoreLimit} bajas`
                    : `Alpha ${roomState.scoreA} – ${roomState.scoreB} Omega`}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  label: roomState.mode === 'ffa' ? 'Clasificación individual' : 'Equipo Alpha',
                  color: 'text-cyan-400',
                  list: alphaPlayers,
                },
                ...(roomState.mode === 'ffa'
                  ? []
                  : [{ label: 'Equipo Omega', color: 'text-orange-400', list: omegaPlayers }]),
              ].map((col) => (
                <div key={col.label} className="rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                  <div className={`text-xs font-bold mb-2 ${col.color}`}>{col.label}</div>
                  <div className="space-y-1.5">
                    {col.list.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded bg-slate-900/75"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`truncate ${p.id === localPlayerId ? 'text-amber-300 font-bold' : 'text-slate-200'}`}>
                            {p.name}
                          </span>
                          {p.speaking && <Radio className="w-3 h-3 text-emerald-400 shrink-0" />}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono-num text-slate-300">
                            {p.kills}B / {p.deaths}M
                          </span>
                          {!p.isBot && p.id !== localPlayerId && (
                            <button
                              onClick={() => onTogglePeerMute(p.id)}
                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                              title="Silenciar jugador"
                            >
                              {mutedPeers.has(p.id) ? (
                                <VolumeX className="w-3.5 h-3.5 text-red-400" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* End-of-Match 15-Second Map Voting Modal */}
      {roomState.phase === 'voting' && roomState.voteOptions && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-4 pointer-events-auto">
          <div className="w-full max-w-3xl rounded-2xl border-2 border-cyan-500/35 bg-[#080d1a] p-6 space-y-5 shadow-2xl text-center">
            <div>
              <div className="text-xs font-bold text-amber-400 tracking-wider">PARTIDA FINALIZADA</div>
              <h2 className="font-display text-2xl font-extrabold text-white mt-1">
                {roomState.winnerTeam === 'DRAW'
                  ? 'Empate Táctico'
                  : roomState.mode === 'ffa'
                    ? `Victoria para ${roomState.players.find((p) => p.id === roomState.winnerPlayerId)?.name ?? 'el jugador'}`
                    : `Victoria para Equipo ${roomState.winnerTeam === 'A' ? 'Alpha' : 'Omega'}`}
              </h2>
              <p className="text-sm text-slate-300 mt-1">
                Vota el siguiente mapa en vivo ({roomState.voteRemainingSec ?? 15}s)
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              {roomState.voteOptions.map((opt) => {
                const chosen = myVote === opt.mapId;
                const mInfo = getMapDef(opt.mapId);
                return (
                  <button
                    key={opt.mapId}
                    onClick={() => {
                      setMyVote(opt.mapId);
                      onVoteMap(opt.mapId);
                    }}
                    className={`p-4 rounded-xl border-2 transition-all flex flex-col justify-between gap-3 ${
                      chosen
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-slate-950/85 border-slate-800 hover:border-slate-600 text-slate-200'
                    }`}
                  >
                    <div>
                      <div
                        className="h-2 w-12 rounded-full mb-3"
                        style={{ backgroundColor: mInfo.theme.accentColor }}
                      />
                      <div className="font-display text-base font-bold">{opt.name}</div>
                      <div className="text-xs text-slate-400 mt-1">{opt.subtitle}</div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
                      <span className="text-cyan-300 font-semibold">{chosen ? 'Tu voto' : 'Votar'}</span>
                      <span className="font-mono-num font-bold text-amber-300">{opt.votes} votos</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
