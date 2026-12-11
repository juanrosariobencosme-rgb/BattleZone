import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flame,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Share2,
  ShoppingBag,
  Swords,
  UserCog,
  Users,
  Zap,
  X,
} from 'lucide-react';
import { OperatorCustomizerPanel } from './OperatorCustomizerPanel';
import { getMapDef, MAP_LIST } from '../shared/maps';
import {
  EXCLUSIVE_WEAPONS,
  GRENADE_LIST,
  MELEE_LIST,
  PISTOL_WEAPONS,
  PRIMARY_WEAPONS,
} from '../shared/weapons';
import type {
  GameMode,
  LeaderboardEntry,
  GrenadeId,
  MapId,
  MeleeStyle,
  PistolId,
  PlayerProfile,
  PrimaryWeaponId,
  RoomSummary,
  WeaponId,
} from '../shared/types';
import { AdManager } from '../game/AdManager';
import { AudioEngine } from '../game/AudioEngine';

interface LobbyOverlayProps {
  profile: PlayerProfile;
  rooms: RoomSummary[];
  leaderboard: LeaderboardEntry[];
  pingMs: number;
  wsConnected: boolean;
  errorText: string;
  invitedRoomId: string | null;
  onDismissInvite: () => void;
  onCopyInvite: (roomId: string) => Promise<boolean>;
  onUpdateProfile: (next: PlayerProfile) => void;
  onRefreshRooms: () => void;
  onQuickPlay: () => void;
  onJoinRoom: (roomId: string, password?: string) => void;
  onCreateRoom: (payload: {
    name: string;
    mode: GameMode;
    mapId: MapId;
    password?: string;
    scoreLimit: number;
    timeLimitMin: number;
  }) => void;
  onOpenShop: () => void;
  onPreviewMap: (mapId: MapId) => void;
  onPreviewShowcaseWeapon: (weaponId: WeaponId) => void;
  onToggleCustomizer: (open: boolean) => void;
}

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  profile,
  rooms,
  leaderboard,
  pingMs,
  wsConnected,
  errorText,
  invitedRoomId,
  onDismissInvite,
  onCopyInvite,
  onUpdateProfile,
  onRefreshRooms,
  onQuickPlay,
  onJoinRoom,
  onCreateRoom,
  onOpenShop,
  onPreviewMap,
  onPreviewShowcaseWeapon,
  onToggleCustomizer,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [showLinkAccount, setShowLinkAccount] = useState(false);
  const [linkEmailInput, setLinkEmailInput] = useState(profile.linkedEmail || '');
  const [passwordPromptRoom, setPasswordPromptRoom] = useState<RoomSummary | null>(null);
  const [roomPasswordInput, setRoomPasswordInput] = useState('');
  const [copiedRoomId, setCopiedRoomId] = useState<string | null>(null);
  const [modeFilter, setModeFilter] = useState<'ALL' | GameMode>('ALL');
  const [leaderboardMode, setLeaderboardMode] = useState<'kills' | 'damage'>('kills');
  const [roomPage, setRoomPage] = useState(0);
  const [mobilePanel, setMobilePanel] = useState<'loadout' | 'rooms'>('rooms');
  const [mobileLoadoutTab, setMobileLoadoutTab] = useState<'primary' | 'pistol' | 'melee' | 'grenade'>('primary');

  const [roomName, setRoomName] = useState('Arena Rivals 4v4');
  const [mode, setMode] = useState<GameMode>('4v4');
  const [mapId, setMapId] = useState<MapId>('cargo_dock');
  const [password, setPassword] = useState('');
  const [scoreLimit, setScoreLimit] = useState(35);
  const [timeLimitMin, setTimeLimitMin] = useState(5);

  useEffect(() => {
    if (!invitedRoomId || rooms.length === 0) return;
    const match = rooms.find((r) => r.id === invitedRoomId);
    if (match && match.hasPassword) {
      setPasswordPromptRoom(match);
      setRoomPasswordInput('');
    }
  }, [invitedRoomId, rooms]);

  const handleCopyClick = async (roomId: string) => {
    AudioEngine.playUiClick();
    const ok = await onCopyInvite(roomId);
    if (ok) {
      setCopiedRoomId(roomId);
      window.setTimeout(() => setCopiedRoomId((cur) => (cur === roomId ? null : cur)), 2000);
    }
  };

  const mapsUntilAd = AdManager.getMapsUntilNextAd(profile.mapasJugados);
  const filteredRooms = modeFilter === 'ALL' ? rooms : rooms.filter((r) => r.mode === modeFilter);
  const roomsPerPage = 3;
  const roomPageCount = Math.max(1, Math.ceil(filteredRooms.length / roomsPerPage));
  const visibleRooms = filteredRooms.slice(roomPage * roomsPerPage, roomPage * roomsPerPage + roomsPerPage);
  const rankedPlayers = [...leaderboard].sort((a, b) =>
    leaderboardMode === 'kills' ? b.kills - a.kills : b.damage - a.damage
  );
  const visiblePrimaryWeapons = [...PRIMARY_WEAPONS, ...EXCLUSIVE_WEAPONS];

  const handleSaveLink = (e: React.FormEvent) => {
    e.preventDefault();
    AudioEngine.playUiClick();
    onUpdateProfile({ ...profile, linkedEmail: linkEmailInput.trim() || undefined });
    setShowLinkAccount(false);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    AudioEngine.playUiClick();
    onCreateRoom({
      name: roomName,
      mode,
      mapId,
      password: password || undefined,
      scoreLimit,
      timeLimitMin,
    });
    setShowCreate(false);
  };

  const toggleCustomizer = (open: boolean) => {
    setShowCustomizer(open);
    onToggleCustomizer(open);
  };

  useEffect(() => {
    setRoomPage(0);
  }, [modeFilter]);

  return (
    <div
      className={`lobby-overlay-enter fixed inset-0 z-20 flex h-screen min-h-0 flex-col overflow-hidden p-3 md:p-4 ${
        showCustomizer
          ? 'bg-gradient-to-r from-[#050811]/92 via-transparent to-[#050811]/15'
          : 'bg-gradient-to-r from-[#050811]/90 via-[#050811]/25 to-[#050811]/88'
      }`}
    >
      {/* Top Esports Command Header */}
      <div className="lobby-topbar flex h-[76px] shrink-0 items-center justify-between gap-4 max-w-[1600px] w-full mx-auto">
        <div className="flex items-center gap-4">
          <img
            src="/assets/aistudio/image_643f0ca4.png"
            alt="WEB STRIKE Logo"
            className="h-14 w-auto rounded-xl border-2 border-cyan-400/50 shadow-xl object-cover"
            referrerPolicy="no-referrer"
          />
          <div className="lobby-nickname">
            <h1 className="font-display text-2xl md:text-3xl font-extrabold tracking-wider text-white">
              WEB STRIKE <span className="text-cyan-400">RIVALS</span>
            </h1>
            <p className="text-xs text-slate-300">
              Duelos Tácticos 3D · 4 Slots de Combate · 10 Arenas Multinivel · Voz WebRTC
            </p>
          </div>

          <div className="lobby-ranking-panel hidden xl:block w-[285px] rounded-xl border border-cyan-400/25 bg-[#070c18]/92 p-2 shadow-xl">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-xs font-bold text-white">TOP 50 GLOBAL</span>
              <div className="flex rounded bg-slate-950 p-0.5">
                <button
                  type="button"
                  onClick={() => setLeaderboardMode('kills')}
                  className={`rounded px-2 py-1 text-[10px] font-bold ${leaderboardMode === 'kills' ? 'bg-cyan-400 text-slate-950' : 'text-slate-400'}`}
                >
                  Kills
                </button>
                <button
                  type="button"
                  onClick={() => setLeaderboardMode('damage')}
                  className={`rounded px-2 py-1 text-[10px] font-bold ${leaderboardMode === 'damage' ? 'bg-amber-400 text-slate-950' : 'text-slate-400'}`}
                >
                  Daño
                </button>
              </div>
            </div>
            <div className="space-y-1 overflow-hidden">
              {rankedPlayers.slice(0, 3).map((player, index) => (
                <div key={player.id} className="flex items-center gap-2 rounded bg-slate-950/75 px-2 py-1 text-[11px]">
                  <span className="w-5 font-mono-num text-slate-500">#{index + 1}</span>
                  <span className="flex-1 truncate text-slate-200">{player.name}</span>
                  <span className="font-mono-num font-bold text-cyan-300">
                    {leaderboardMode === 'kills' ? player.kills : player.damage}
                  </span>
                </div>
              ))}
              {rankedPlayers.length === 0 && <p className="py-2 text-center text-xs text-slate-500">Sin datos todavía</p>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#080d1a] border border-amber-500/45 shadow-md">
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="font-mono-num text-sm font-bold text-amber-300">{profile.coins}</span>
            <span className="text-xs text-slate-400">Coins</span>
          </div>

          <button
            onClick={() => {
              AudioEngine.playUiClick();
              toggleCustomizer(!showCustomizer);
            }}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-extrabold transition-colors whitespace-nowrap shadow-md border ${
              showCustomizer
                ? 'bg-amber-400 border-amber-300 text-slate-950'
                : 'bg-[#080d1a] hover:bg-slate-800 border-cyan-400/55 text-cyan-300'
            }`}
          >
            <UserCog className="w-4 h-4" />
            {showCustomizer ? 'Cerrar Taller 3D' : 'Personalizar Operador'}
          </button>

          <button
            onClick={() => {
              AudioEngine.playUiClick();
              onOpenShop();
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-sm font-extrabold text-slate-950 transition-colors whitespace-nowrap shadow-md"
          >
            <ShoppingBag className="w-4 h-4" />
            Armería & Skins
          </button>

          <button
            onClick={() => {
              AudioEngine.playUiClick();
              setShowLinkAccount(true);
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#080d1a] hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors whitespace-nowrap"
          >
            <Link2 className="w-3.5 h-3.5 text-amber-400" />
            {profile.linkedEmail ? profile.linkedEmail : 'Vincular Cuenta'}
          </button>
        </div>
      </div>

      {/* Left Loadout Panel (or Left Customizer Studio) + Open Center 3D Operator Showcase + Right Server Browser */}
      <div className="flex h-10 shrink-0 items-center gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePanel('loadout')}
          className={`flex-1 rounded-lg border px-3 py-2 text-xs font-bold ${
            mobilePanel === 'loadout'
              ? 'border-cyan-400 bg-cyan-400 text-slate-950'
              : 'border-slate-700 bg-slate-950/80 text-slate-300'
          }`}
        >
          Mi carga
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('rooms')}
          className={`flex-1 rounded-lg border px-3 py-2 text-xs font-bold ${
            mobilePanel === 'rooms'
              ? 'border-cyan-400 bg-cyan-400 text-slate-950'
              : 'border-slate-700 bg-slate-950/80 text-slate-300'
          }`}
        >
          Salas activas
        </button>
      </div>

      <div
        className={`lobby-layout mobile-panel-${mobilePanel} min-h-0 flex-1 gap-3 max-w-[1600px] w-full mx-auto items-stretch`}
      >
        {showCustomizer ? (
          <div className="lobby-customizer min-h-0">
            <OperatorCustomizerPanel
              appearance={profile.appearance}
              onChange={(nextAppearance) => onUpdateProfile({ ...profile, appearance: nextAppearance })}
              onPreviewWeapon={onPreviewShowcaseWeapon}
              onClose={() => toggleCustomizer(false)}
            />
          </div>
        ) : (
        /* Left: Rivals 4-Slot Loadout & Quick Play */
        <div
          className={`lobby-loadout mobile-loadout-${mobileLoadoutTab} min-h-0 rounded-2xl border-2 border-cyan-400/35 bg-[#070c18]/94 p-3 flex flex-col gap-2.5 shadow-2xl overflow-hidden`}
        >
          <div className="lobby-nickname">
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="nickname-input" className="block text-xs font-bold text-cyan-300">
                Apodo de Operador
              </label>
              <button
                onClick={() => {
                  AudioEngine.playUiClick();
                  toggleCustomizer(true);
                }}
                className="text-[11px] font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1"
              >
                <UserCog className="w-3.5 h-3.5" /> Apariencia 3D
              </button>
            </div>

            <div className="mobile-loadout-tabs hidden grid-cols-4 gap-1">
              {([
                ['primary', 'Principal'],
                ['pistol', 'Pistola'],
                ['melee', 'Blanca'],
                ['grenade', 'Granada'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMobileLoadoutTab(id)}
                  className={`rounded-md border px-1 py-1.5 text-[10px] font-bold ${
                    mobileLoadoutTab === id
                      ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <input
              id="nickname-input"
              type="text"
              maxLength={18}
              placeholder="Ej. ShadowRival"
              value={profile.nickname}
              onChange={(e) => onUpdateProfile({ ...profile, nickname: e.target.value })}
              className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:outline-none text-sm font-bold text-white"
            />
          </div>

          {/* Slot 1: Primary (8 weapons) */}
          <div className="lobby-primary">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider">
                1 · Arma Principal ({visiblePrimaryWeapons.length})
              </span>
              <span className="text-[10px] text-amber-400 font-semibold">
                {profile.equippedSkins[profile.selectedPrimary]}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {visiblePrimaryWeapons.map((w) => {
                const isExclusive = w.isExclusive;
                const locked = isExclusive && !profile.unlockedExclusiveWeapons?.includes(w.id as 'eclipse_x');
                return (
                <button
                  key={w.id}
                  disabled={locked}
                  onClick={() => {
                    AudioEngine.playUiClick();
                    onUpdateProfile({ ...profile, selectedPrimary: w.id as PrimaryWeaponId });
                    onPreviewShowcaseWeapon(w.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border text-left transition-all ${
                    locked
                      ? 'cursor-not-allowed border-purple-500/30 bg-purple-950/30 text-purple-300/60'
                      : profile.selectedPrimary === w.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-white'
                      : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="truncate flex items-center gap-1">
                    {locked && <Lock className="h-3 w-3 shrink-0" />}
                    {w.shortName}
                  </div>
                  <div className="text-[10px] text-slate-400 font-normal truncate">{w.category}</div>
                </button>
                );
              })}
            </div>
          </div>

          {/* Slot 2: Secondary Pistols (3 pistols) */}
          <div className="lobby-pistol">
            <div className="text-[11px] font-extrabold text-cyan-300 uppercase tracking-wider mb-1">
              2 · Pistola Secundaria ({PISTOL_WEAPONS.length})
            </div>
            <div className="grid grid-cols-5 gap-1">
              {PISTOL_WEAPONS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    AudioEngine.playUiClick();
                    onUpdateProfile({ ...profile, selectedPistol: p.id as PistolId });
                    onPreviewShowcaseWeapon(p.id);
                  }}
                  className={`px-2 py-1.5 rounded-lg text-xs font-bold border text-left transition-all ${
                    profile.selectedPistol === p.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-white'
                      : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <div className="truncate">{p.shortName}</div>
                  <div className="text-[10px] text-slate-400 font-normal truncate">{p.category}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Slot 3: Dedicated Armas Blancas Section (6 melee weapons) */}
          <div className="lobby-melee">
            <div className="text-[11px] font-extrabold text-emerald-300 uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5" /> 3 · Armas Blancas ({MELEE_LIST.length})
            </div>
            <div className="grid grid-cols-4 gap-1">
              {MELEE_LIST.map((m) => {
                const selected = (profile.appearance.meleeStyle ?? 'tactical') === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      AudioEngine.playUiClick();
                      onUpdateProfile({
                        ...profile,
                        appearance: { ...profile.appearance, meleeStyle: m.id as MeleeStyle },
                      });
                      onPreviewShowcaseWeapon('knife');
                    }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border text-left transition-all ${
                      selected
                        ? 'bg-emerald-500/20 border-emerald-400 text-white'
                        : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                      <span className="truncate">{m.shortName}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Slot 4: Grenades (6 grenades) */}
          <div className="lobby-grenade">
            <div className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wider mb-1">
              4 / G · Granada Táctica ({GRENADE_LIST.length})
            </div>
            <div className="grid grid-cols-3 gap-1">
              {GRENADE_LIST.map((g) => (
                <button
                  key={g.id}
                  title={g.description}
                  onClick={() => {
                    AudioEngine.playUiClick();
                    onUpdateProfile({ ...profile, selectedGrenade: g.id as GrenadeId });
                  }}
                  className={`px-2 py-1.5 rounded-lg text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${
                    profile.selectedGrenade === g.id
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Flame className="w-3 h-3 shrink-0" style={{ color: g.color }} />
                  <span className="truncate">{g.shortName}</span>
                </button>
              ))}
            </div>
          </div>

          {errorText && (
            <div className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/40 text-xs text-red-300">
              {errorText}
            </div>
          )}

          <div className="lobby-actions grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={() => {
                AudioEngine.playUiClick();
                onQuickPlay();
              }}
              className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-display font-extrabold text-sm tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg"
            >
              <Zap className="w-5 h-5 fill-current" />
              PARTIDA RÁPIDA
            </button>

            <button
              onClick={() => {
                AudioEngine.playUiClick();
                setShowCreate(true);
              }}
              className="w-full py-2.5 px-3 rounded-xl bg-slate-800/95 hover:bg-slate-700 border border-slate-600/70 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4 text-cyan-400" />
              Crear Sala Personalizada
            </button>
          </div>

          <div className="lobby-stats pt-2.5 border-t border-slate-800/90 grid grid-cols-3 text-center text-xs">
            <div>
              <div className="text-slate-400">Bajas</div>
              <div className="font-mono-num font-bold text-white text-sm">{profile.kills}</div>
            </div>
            <div>
              <div className="text-slate-400">Victorias</div>
              <div className="font-mono-num font-bold text-cyan-300 text-sm">{profile.wins}</div>
            </div>
            <div>
              <div className="text-slate-400">Ciclo Mapas</div>
              <div className="font-mono-num font-bold text-amber-300 text-sm">{profile.mapasJugados}/5</div>
            </div>
          </div>
        </div>
        )}

        {/* Center Spacer: Leaves the 3D Operator Showcase clearly visible */}
        <div className="lobby-showcase hidden min-h-0 items-end justify-center pointer-events-none pb-6">
          <div className="rounded-full border border-cyan-400/20 bg-slate-950/55 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.22em] text-cyan-300/60">
            Operador en vista previa
          </div>
        </div>

        {/* Right: Live Server Browser */}
        {!showCustomizer && (
        <div className="lobby-rooms min-h-0 rounded-2xl border-2 border-slate-700/80 bg-[#070c18]/94 p-3 flex flex-col shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
            <div>
              <h2 className="font-display text-lg font-extrabold text-white tracking-wide">
                SALAS ACTIVAS EN VIVO
              </h2>
              <p className="text-[11px] text-slate-400">
                Pasa el cursor para previsualizar o comparte el link con amigos
              </p>
            </div>

            <div className="flex items-center gap-2">
              {rankedPlayers[0] && (
                <div className="lobby-ranking-summary hidden items-center gap-2 rounded-lg border border-slate-700 bg-slate-950/90 px-2 py-1 text-[10px]">
                  <span className="font-bold text-cyan-300">TOP {rankedPlayers[0].name}</span>
                  <span className="text-slate-400">
                    {leaderboardMode === 'kills' ? `${rankedPlayers[0].kills} KILLS` : `${rankedPlayers[0].damage} DAÑO`}
                  </span>
                </div>
              )}
              <span className={`font-mono-num text-xs font-bold ${wsConnected ? 'text-emerald-400' : 'text-amber-400'}`}>
                {wsConnected ? `${pingMs} ms` : 'Reconectando...'}
              </span>
              <button
                onClick={() => {
                  AudioEngine.playUiClick();
                  onRefreshRooms();
                }}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Actualizar
              </button>
            </div>
          </div>

          {invitedRoomId && (
            <div className="mb-3 px-3 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/50 flex items-center justify-between gap-2 text-xs text-cyan-200">
              <span>Enlace de invitación activo para sala seleccionada.</span>
              <button
                type="button"
                onClick={onDismissInvite}
                className="text-slate-300 hover:text-white"
                aria-label="Cerrar aviso"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 mb-3 bg-slate-950/90 p-1 rounded-lg border border-slate-800 self-start">
            {(['ALL', '2v2', '4v4', '6v6', '8v8', 'ffa'] as const).map((m) => (
              <button
                key={m}
                onClick={() => {
                  AudioEngine.playUiClick();
                  setModeFilter(m);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                  modeFilter === m ? 'bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m === 'ALL' ? 'Todos' : m === 'ffa' ? 'Todos contra todos' : m}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 space-y-2">
            {visibleRooms.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-sm text-slate-400 border border-dashed border-slate-800 rounded-xl">
                No hay salas activas en este filtro. ¡Crea una nueva sala!
              </div>
            ) : (
              visibleRooms.map((room, index) => {
                const mapInfo = getMapDef(room.mapId);
                const total = room.realPlayers + room.botCount;
                const fillPct = Math.min(100, (total / room.maxPlayers) * 100);
                return (
                  <div
                    key={room.id}
                    onMouseEnter={() => onPreviewMap(room.mapId)}
                    style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                    className="lobby-room-card flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/90 border border-slate-800 hover:border-cyan-400/70 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className="w-2 h-10 rounded-full shrink-0"
                        style={{ backgroundColor: mapInfo.theme.accentColor }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {room.hasPassword && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          <span className="font-display font-bold text-sm text-white truncate">
                            {room.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5 flex-wrap">
                          <span className="text-cyan-300 font-bold">
                            {room.mode === 'ffa' ? 'Todos contra todos' : room.mode}
                          </span>
                          {room.phase === 'waiting' && <span className="text-amber-300">· En espera</span>}
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-200">{room.mapName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {room.scoreA}–{room.scoreB}/{room.scoreLimit}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-20 text-right">
                        <div className="flex items-center gap-1 text-xs font-mono-num text-white justify-end">
                          <Users className="w-3.5 h-3.5 text-cyan-400" />
                          <span>
                            {total}/{room.maxPlayers}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                          <div className="h-full bg-cyan-400" style={{ width: `${fillPct}%` }} />
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-num mt-0.5">
                          {room.realPlayers}R · {room.botCount}B
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyClick(room.id)}
                        title="Copiar enlace para invitar amigos"
                        className={`p-2 rounded-lg border text-xs font-bold transition-colors ${
                          copiedRoomId === room.id
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                            : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-cyan-300'
                        }`}
                      >
                        {copiedRoomId === room.id ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                      </button>

                      <button
                        onClick={() => {
                          AudioEngine.playUiClick();
                          if (room.hasPassword) {
                            setPasswordPromptRoom(room);
                            setRoomPasswordInput('');
                          } else {
                            onJoinRoom(room.id);
                          }
                        }}
                        className="px-3.5 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display font-extrabold text-xs tracking-wide transition-colors whitespace-nowrap"
                      >
                        JUGAR
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {filteredRooms.length > roomsPerPage && (
            <div className="flex items-center justify-between border-t border-slate-800 pt-2">
              <span className="text-[10px] font-mono-num text-slate-500">
                {roomPage * roomsPerPage + 1}–{Math.min((roomPage + 1) * roomsPerPage, filteredRooms.length)} / {filteredRooms.length}
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setRoomPage((page) => Math.max(0, page - 1))}
                  disabled={roomPage === 0}
                  className="rounded-md border border-slate-700 bg-slate-900 p-1.5 text-slate-300 disabled:opacity-30"
                  aria-label="Salas anteriores"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setRoomPage((page) => Math.min(roomPageCount - 1, page + 1))}
                  disabled={roomPage >= roomPageCount - 1}
                  className="rounded-md border border-slate-700 bg-slate-900 p-1.5 text-slate-300 disabled:opacity-30"
                  aria-label="Salas siguientes"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
        )}
      </div>

      {/* Bottom Controls Hint Bar */}
      <div className="flex h-8 shrink-0 items-center justify-between text-[11px] text-slate-300 gap-2 max-w-[1600px] w-full mx-auto">
        <span>
          1 Principal · 2 Pistola · 3 Arma Blanca · 4/G Granada · W Correr · C Deslizar · B Armas · V Voz · T Chat
        </span>
        <span className="text-slate-400">
          Cero anuncios en combate · Faltan {mapsUntilAd} mapas para ciclo patrocinado
        </span>
      </div>

      {/* Create Room Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-lg rounded-2xl border-2 border-cyan-500/35 bg-[#080d1a] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Crear Sala Multijugador</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Nombre de la Sala</label>
              <input
                type="text"
                required
                maxLength={32}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Modo</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as GameMode)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  <option value="2v2">2v2 (4 jugadores)</option>
                  <option value="4v4">4v4 (8 jugadores)</option>
                  <option value="6v6">6v6 (12 jugadores)</option>
                  <option value="8v8">8v8 (16 jugadores)</option>
                  <option value="ffa">Todos contra todos (16 jugadores)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Mapa Inicial</label>
                <select
                  value={mapId}
                  onChange={(e) => {
                    const next = e.target.value as MapId;
                    setMapId(next);
                    onPreviewMap(next);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                >
                  {MAP_LIST.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Límite de Puntos</label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={scoreLimit}
                  onChange={(e) => setScoreLimit(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Tiempo (min)</label>
                <input
                  type="number"
                  min={2}
                  max={15}
                  value={timeLimitMin}
                  onChange={(e) => setTimeLimitMin(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Contraseña (opc.)</label>
                <input
                  type="password"
                  placeholder="Abierta"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
              >
                Crear sala y esperar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Password Prompt Modal */}
      {passwordPromptRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onJoinRoom(passwordPromptRoom.id, roomPasswordInput);
              setPasswordPromptRoom(null);
            }}
            className="w-full max-w-sm rounded-xl border border-slate-700 bg-[#080d1a] p-5 space-y-4"
          >
            <h3 className="font-display text-base font-bold text-white">
              Contraseña para {passwordPromptRoom.name}
            </h3>
            <input
              type="password"
              autoFocus
              required
              placeholder="Ingresa la contraseña"
              value={roomPasswordInput}
              onChange={(e) => setRoomPasswordInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasswordPromptRoom(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300"
              >
                Cancelar
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-cyan-400 text-slate-950 text-xs font-bold">
                Entrar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Link Account Modal */}
      {showLinkAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
          <form
            onSubmit={handleSaveLink}
            className="w-full max-w-md rounded-xl border border-slate-700 bg-[#080d1a] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Guardar / Vincular Cuenta</h3>
              <button type="button" onClick={() => setShowLinkAccount(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Tu progreso (Strike Coins, skins desbloqueadas y estadísticas) se guarda automáticamente en este navegador.
              Opcionalmente vincula tu correo para identificar tu perfil.
            </p>
            <input
              type="email"
              placeholder="jugador@correo.com"
              value={linkEmailInput}
              onChange={(e) => setLinkEmailInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLinkAccount(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-xs text-slate-300"
              >
                Cerrar
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 text-xs font-bold">
                Guardar Perfil
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
