import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LobbyOverlay } from './components/LobbyOverlay';
import { GameHUD, type KillBannerInfo, type LocalHudState } from './components/GameHUD';
import { ShopModal } from './components/ShopModal';
import { ThreeEngine } from './game/ThreeEngine';
import { AudioEngine } from './game/AudioEngine';
import { VoiceManager, type VoiceMode } from './game/VoiceManager';
import { AdManager } from './game/AdManager';
import { loadProfile, saveProfile } from './game/PlayerStorage';
import type {
  ChatMessage,
  ClientMessage,
  LeaderboardEntry,
  GameMode,
  GrenadeId,
  KillFeedItem,
  LoadoutSlot,
  MapId,
  MeleeStyle,
  PistolId,
  PlayerProfile,
  PrimaryWeaponId,
  RoomStatePayload,
  RoomSummary,
  ServerMessage,
  Team,
  WeaponId,
} from './shared/types';

const DEFAULT_PRODUCTION_WS_URL = 'wss://web-strike-rivals-production.up.railway.app/ws';

function getWeaponForSlot(profile: PlayerProfile, slot: LoadoutSlot): WeaponId {
  if (slot === 1) return profile.selectedPrimary;
  if (slot === 2) return profile.selectedPistol;
  return 'knife';
}

function readRoomFromUrl(): string | null {
  try {
    const val = new URLSearchParams(window.location.search).get('room');
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ThreeEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const voiceRef = useRef<VoiceManager | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const [activeSlot, setActiveSlot] = useState<LoadoutSlot>(1);
  const activeSlotRef = useRef<LoadoutSlot>(activeSlot);
  activeSlotRef.current = activeSlot;

  const [view, setView] = useState<'lobby' | 'pre_ad' | 'playing'>('lobby');
  const viewRef = useRef(view);
  viewRef.current = view;

  const [showShop, setShowShop] = useState(false);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [pingMs, setPingMs] = useState(18);
  const [wsConnected, setWsConnected] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [webglLost, setWebglLost] = useState(false);

  const [pendingInviteRoomId, setPendingInviteRoomId] = useState<string | null>(() => readRoomFromUrl());
  const pendingInviteRef = useRef<string | null>(pendingInviteRoomId);
  pendingInviteRef.current = pendingInviteRoomId;
  const inviteHandledRef = useRef(false);

  const [localPlayerId, setLocalPlayerId] = useState('');
  const localPlayerIdRef = useRef(localPlayerId);
  localPlayerIdRef.current = localPlayerId;

  const [localTeam, setLocalTeam] = useState<Team>('A');
  const localTeamRef = useRef<Team>(localTeam);
  localTeamRef.current = localTeam;

  const activeRoomRef = useRef<{ roomId: string; password?: string } | null>(null);
  const pendingJoinPasswordRef = useRef<string | undefined>(undefined);

  const [roomState, setRoomState] = useState<RoomStatePayload | null>(null);
  const [killFeed, setKillFeed] = useState<KillFeedItem[]>([]);
  const [killBanner, setKillBanner] = useState<KillBannerInfo | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  const [hitmarker, setHitmarker] = useState({ active: false, headshot: false });
  const [damageFlash, setDamageFlash] = useState(false);
  const [flashAlpha, setFlashAlpha] = useState(0);
  const [empSlowed, setEmpSlowed] = useState(false);

  const empSlowTimerRef = useRef<number>(0);
  const flashDecayTimerRef = useRef<number>(0);
  const hitmarkerTimerRef = useRef<number>(0);
  const killBannerTimerRef = useRef<number>(0);
  const damageFlashTimerRef = useRef<number>(0);

  const [mutedPeers, setMutedPeers] = useState<Set<string>>(() => new Set());
  const [hud, setHud] = useState<LocalHudState>({
    ammo: 30,
    magSize: 30,
    reloading: false,
    ads: false,
    sprinting: false,
    crouching: false,
    sliding: false,
    spread: 0.02,
    pointerLocked: false,
    grenadeCooldownPct: 1,
    lootChestNearby: false,
  });

  const [adProgress, setAdProgress] = useState({ spot: 1, total: 2, secondsLeft: 4 });
  const pendingRoomJoinRef = useRef<(() => void) | null>(null);

  const sendWs = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  const syncEngineLoadout = useCallback(
    (nextProfile: PlayerProfile, slot: LoadoutSlot) => {
      const wId = getWeaponForSlot(nextProfile, slot);
      const skinId = nextProfile.equippedSkins[wId] || 'default';
      engineRef.current?.setLoadout(
        wId,
        skinId,
        nextProfile.selectedGrenade,
        nextProfile.appearance.meleeStyle
      );
      engineRef.current?.setShowcaseLoadout(
        nextProfile.selectedPrimary,
        nextProfile.equippedSkins[nextProfile.selectedPrimary] || 'default',
        nextProfile.appearance
      );
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        sendWs({
          type: 'player:loadout',
          weaponId: wId,
          skinId,
          appearance: nextProfile.appearance,
          damageUpgradeLevel: nextProfile.damageUpgrades?.[wId] ?? 0,
        });
      }
    },
    [sendWs]
  );

  const updateProfile = useCallback(
    (next: PlayerProfile) => {
      profileRef.current = next;
      setProfile(next);
      saveProfile(next);
      AudioEngine.setMuted(next.masterMuted);
      voiceRef.current?.setMode(next.voiceMode);
      engineRef.current?.setSensitivity(next.sensitivity);
      syncEngineLoadout(next, activeSlotRef.current);
    },
    [syncEngineLoadout]
  );

  const syncEngineLoadoutRef = useRef(syncEngineLoadout);
  syncEngineLoadoutRef.current = syncEngineLoadout;
  const updateProfileRef = useRef(updateProfile);
  updateProfileRef.current = updateProfile;

  const switchSlot = useCallback(
    (slot: LoadoutSlot) => {
      setActiveSlot(slot);
      activeSlotRef.current = slot;
      syncEngineLoadout(profileRef.current, slot);
    },
    [syncEngineLoadout]
  );

  useEffect(() => {
    const vm = new VoiceManager(
      (targetId, signalType, data) => {
        sendWs({ type: 'rtc:signal', targetId, signalType, data });
      },
      (speaking) => {
        sendWs({ type: 'rtc:speaking', speaking });
      }
    );
    vm.setMode(profileRef.current.voiceMode);
    voiceRef.current = vm;
    AudioEngine.setMuted(profileRef.current.masterMuted);

    return () => {
      vm.dispose();
      voiceRef.current = null;
    };
  }, [sendWs]);

  useEffect(() => {
    if (!canvasMountRef.current) return;
    const engine = new ThreeEngine(canvasMountRef.current, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onPlayerStateSend: (st) => sendWs({ type: 'player:state', ...st }),
      onShootSend: (payload) => sendWs({ type: 'player:shoot', ...payload }),
      onGrenadeSend: (payload) => sendWs({ type: 'player:grenade', ...payload }),
      onSlotSwitch: (slot) => {
        switchSlot(slot);
      },
      onToggleChat: () => setChatOpen((prev) => !prev),
      onToggleScoreboard: (held) => setScoreboardOpen(held),
      onToggleLoadout: () => setLoadoutOpen((prev) => !prev),
      onPttChange: (held) => voiceRef.current?.setPttHeld(held),
      onWebGLContextLost: () => setWebglLost(true),
      onLootChestOpen: () => sendWs({ type: 'loot:open' }),
    });

    engine.setSensitivity(profileRef.current.sensitivity);
    const initialW = getWeaponForSlot(profileRef.current, activeSlotRef.current);
    engine.setLoadout(
      initialW,
      profileRef.current.equippedSkins[initialW] || 'default',
      profileRef.current.selectedGrenade,
      profileRef.current.appearance.meleeStyle
    );
    engine.setShowcaseLoadout(
      profileRef.current.selectedPrimary,
      profileRef.current.equippedSkins[profileRef.current.selectedPrimary] || 'default',
      profileRef.current.appearance
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [sendWs, switchSlot]);

  useEffect(() => {
    const localPlayer = roomState?.players.find((p) => p.id === localPlayerId);
    const deadInMatch = view === 'playing' && localPlayer && !localPlayer.alive;
    const anyModal =
      chatOpen ||
      loadoutOpen ||
      showShop ||
      view !== 'playing' ||
      roomState?.phase === 'waiting' ||
      roomState?.phase === 'voting' ||
      Boolean(deadInMatch);
    engineRef.current?.setUiModalOpen(anyModal);
  }, [chatOpen, loadoutOpen, showShop, view, roomState, localPlayerId]);

  const effectiveNickname = useCallback(() => {
    const cur = profileRef.current;
    return cur.nickname.trim() || `Rival-${Math.floor(Math.random() * 900 + 100)}`;
  }, []);

  const clearRoomUrlParam = useCallback(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore
    }
  }, []);

  // Persistent session-wide WebSocket connection (never closes on state changes!)
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer = 0;
    let pingTimer = 0;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const configuredWsUrl = import.meta.env.VITE_WS_URL?.trim().replace(/\/+$/, '');
      const wsBaseUrl = configuredWsUrl
        ? configuredWsUrl.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:')
        : import.meta.env.PROD
          ? DEFAULT_PRODUCTION_WS_URL
          : `${proto}//${window.location.host}/ws`;
      const wsUrl = wsBaseUrl.endsWith('/ws') ? wsBaseUrl : `${wsBaseUrl}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setErrorText('');
        ws.send(JSON.stringify({ type: 'lobby:list' }));
        ws.send(JSON.stringify({ type: 'ping', t: performance.now() }));

        // If connection dropped mid-match, automatically re-enter active room
        if (activeRoomRef.current && viewRef.current === 'playing') {
          const cur = profileRef.current;
          const nick = cur.nickname.trim() || `Rival-${Math.floor(Math.random() * 900 + 100)}`;
          pendingJoinPasswordRef.current = activeRoomRef.current.password;
          ws.send(
            JSON.stringify({
              type: 'room:join',
              roomId: activeRoomRef.current.roomId,
              password: activeRoomRef.current.password,
              nickname: nick,
              weaponId: cur.selectedPrimary,
              skinId: cur.equippedSkins[cur.selectedPrimary] || 'default',
              appearance: cur.appearance,
              damageUpgradeLevel: cur.damageUpgrades?.[cur.selectedPrimary] ?? 0,
            } satisfies ClientMessage)
          );
        }

        window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', t: performance.now() }));
          }
        }, 4000);
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMessage;
        } catch {
          return;
        }

        if (msg.type === 'pong') {
          setPingMs(Math.max(1, Math.round(performance.now() - msg.t)));
          return;
        }

        if (msg.type === 'lobby:rooms') {
          setRooms(msg.rooms);
          return;
        }

        if (msg.type === 'lobby:leaderboard') {
          setLeaderboard(msg.entries);
          return;
        }

        if (msg.type === 'room:error') {
          setErrorText(msg.message);
          activeRoomRef.current = null;
          pendingJoinPasswordRef.current = undefined;
          if (viewRef.current !== 'lobby') {
            setRoomState(null);
            setLoadoutOpen(false);
            setScoreboardOpen(false);
            setChatOpen(false);
            engineRef.current?.setMode('title');
            engineRef.current?.setShowcaseFocus('lobby');
            setView('lobby');
          }
          return;
        }

        if (msg.type === 'room:joined') {
          setErrorText('');
          localPlayerIdRef.current = msg.playerId;
          localTeamRef.current = msg.team;
          setLocalPlayerId(msg.playerId);
          setLocalTeam(msg.team);
          setRoomState(msg.state);
          activeRoomRef.current = {
            roomId: msg.state.roomId,
            password: pendingJoinPasswordRef.current,
          };
          setPendingInviteRoomId(null);
          pendingInviteRef.current = null;

          setKillFeed([]);
          setChatMessages([]);
          setActiveSlot(1);
          activeSlotRef.current = 1;
          setView('playing');

          voiceRef.current?.setLocalPlayerId(msg.playerId);
          const me = msg.state.players.find((p) => p.id === msg.playerId);
          engineRef.current?.loadMap(msg.state.mapId);
          engineRef.current?.syncBarrels(msg.state.barrels);
          engineRef.current?.syncLootChest(msg.state.lootChest);
          engineRef.current?.setLocalIdentity(msg.playerId, msg.team, me ? { x: me.x, y: me.y, z: me.z } : undefined);
          engineRef.current?.setLocalAlive(true, me ? { x: me.x, y: me.y, z: me.z } : undefined);
          engineRef.current?.setMode('playing');
          syncEngineLoadoutRef.current(profileRef.current, 1);
          engineRef.current?.syncRemotePlayers(msg.state.players);
          return;
        }

        if (msg.type === 'room:state') {
          setRoomState(msg.state);
          const currentPlayer = msg.state.players.find((p) => p.id === localPlayerIdRef.current);
          if (currentPlayer && currentPlayer.team !== localTeamRef.current) {
            localTeamRef.current = currentPlayer.team;
            setLocalTeam(currentPlayer.team);
          }
          engineRef.current?.syncRemotePlayers(msg.state.players);
          engineRef.current?.syncGrenades(msg.state.grenades);
          engineRef.current?.syncBarrels(msg.state.barrels);
          const realIds = msg.state.players.filter((p) => !p.isBot).map((p) => p.id);
          voiceRef.current?.syncPeers(realIds);
          return;
        }

        if (msg.type === 'player:shot_fx') {
          engineRef.current?.spawnShotFx(
            msg.shooterId,
            msg.weaponId,
            msg.origin,
            msg.endPoint,
            msg.hitPlayerId
          );
          return;
        }

        if (msg.type === 'player:hit_confirm') {
          AudioEngine.playHitmarker(msg.headshot);
          setHitmarker({ active: true, headshot: msg.headshot });
          window.clearTimeout(hitmarkerTimerRef.current);
          hitmarkerTimerRef.current = window.setTimeout(
            () => setHitmarker({ active: false, headshot: false }),
            130
          );
          if (msg.killed) {
            AudioEngine.playKillConfirm();
            setKillBanner({
              victimName: msg.victimName,
              headshot: msg.headshot,
              coinsEarned: msg.coinsEarned,
            });
            window.clearTimeout(killBannerTimerRef.current);
            killBannerTimerRef.current = window.setTimeout(() => setKillBanner(null), 2200);
            const cur = profileRef.current;
            updateProfileRef.current({
              ...cur,
              kills: cur.kills + 1,
              coins: cur.coins + msg.coinsEarned,
            });
          }
          return;
        }

        if (msg.type === 'player:damaged') {
          engineRef.current?.triggerDamageShake();
          setDamageFlash(true);
          window.clearTimeout(damageFlashTimerRef.current);
          damageFlashTimerRef.current = window.setTimeout(() => setDamageFlash(false), 180);
          if (msg.hp <= 0) {
            engineRef.current?.setLocalAlive(false);
            const cur = profileRef.current;
            updateProfileRef.current({ ...cur, deaths: cur.deaths + 1 });
          }
          return;
        }

        if (msg.type === 'player:flash') {
          window.clearInterval(flashDecayTimerRef.current);
          let curAlpha = msg.intensity;
          setFlashAlpha(curAlpha);
          const stepMs = 50;
          const dec = msg.intensity / Math.max(1, msg.durationMs / stepMs);
          flashDecayTimerRef.current = window.setInterval(() => {
            curAlpha = Math.max(0, curAlpha - dec);
            setFlashAlpha(curAlpha);
            if (curAlpha <= 0) {
              window.clearInterval(flashDecayTimerRef.current);
            }
          }, stepMs);
          return;
        }

        if (msg.type === 'player:slow') {
          engineRef.current?.triggerSlow(msg.durationMs);
          setEmpSlowed(true);
          window.clearTimeout(empSlowTimerRef.current);
          empSlowTimerRef.current = window.setTimeout(() => setEmpSlowed(false), msg.durationMs);
          return;
        }

        if (msg.type === 'loot:result') {
          if (msg.obtained && msg.weaponId === 'eclipse_x') {
            const cur = profileRef.current;
            updateProfileRef.current({
              ...cur,
              selectedPrimary: 'eclipse_x',
              unlockedExclusiveWeapons: Array.from(
                new Set([...(cur.unlockedExclusiveWeapons || []), 'eclipse_x'])
              ),
            });
            setActiveSlot(1);
            activeSlotRef.current = 1;
            engineRef.current?.setLoadout(
              'eclipse_x',
              cur.equippedSkins.eclipse_x || 'default',
              cur.selectedGrenade,
              cur.appearance.meleeStyle
            );
          }
          setKillBanner({
            victimName: msg.obtained ? 'ECLIPSE-X OBTENIDA' : 'COFRE VACÍO',
            headshot: msg.obtained,
            coinsEarned: msg.obtained ? 100 : 0,
          });
          window.clearTimeout(killBannerTimerRef.current);
          killBannerTimerRef.current = window.setTimeout(() => setKillBanner(null), 2600);
          return;
        }

        if (msg.type === 'barrel:hit') {
          engineRef.current?.triggerBarrelHit(msg.barrelId, msg.hpPct, {
            x: msg.x,
            y: msg.y + 0.65,
            z: msg.z,
          });
          return;
        }

        if (msg.type === 'barrel:exploded') {
          engineRef.current?.triggerBarrelExplosion({ x: msg.x, y: msg.y, z: msg.z });
          return;
        }

        if (msg.type === 'player:respawn') {
          engineRef.current?.setLocalAlive(true, msg.spawn);
          return;
        }

        if (msg.type === 'killfeed:event') {
          setKillFeed((prev) => [...prev.slice(-8), msg.item]);
          return;
        }

        if (msg.type === 'chat:message') {
          setChatMessages((prev) => [...prev.slice(-24), msg.msg]);
          return;
        }

        if (msg.type === 'match:ended') {
          const cur = profileRef.current;
          const nextMapCount = cur.mapasJugados + 1;
          const won = msg.winnerPlayerId
            ? msg.winnerPlayerId === localPlayerIdRef.current
            : msg.winnerTeam === localTeamRef.current;
          updateProfileRef.current({
            ...cur,
            coins: cur.coins + msg.coinsEarned,
            wins: cur.wins + (won ? 1 : 0),
            matchesPlayed: cur.matchesPlayed + 1,
            mapasJugados: nextMapCount,
          });
          return;
        }

        if (msg.type === 'match:map_changed') {
          const transitionToMap = () => {
            setRoomState(msg.state);
            const me = msg.state.players.find((p) => p.id === localPlayerIdRef.current);
            engineRef.current?.loadMap(msg.mapId);
            engineRef.current?.syncBarrels(msg.state.barrels);
            engineRef.current?.syncLootChest(msg.state.lootChest);
            engineRef.current?.setLocalAlive(true, me ? { x: me.x, y: me.y, z: me.z } : undefined);
            engineRef.current?.syncRemotePlayers(msg.state.players);
            setView('playing');
          };

          if (AdManager.shouldTriggerCycleAd(profileRef.current.mapasJugados)) {
            setView('pre_ad');
            engineRef.current?.exitPointerLock();
            AdManager.runPreMatchCycle((spot, total, secondsLeft) => {
              setAdProgress({ spot, total, secondsLeft });
            }).then(() => {
              const cur = profileRef.current;
              updateProfileRef.current({ ...cur, mapasJugados: 0 });
              transitionToMap();
            });
          } else {
            transitionToMap();
          }
          return;
        }

        if (msg.type === 'rtc:signal') {
          voiceRef.current?.handleSignal(msg.fromId, msg.signalType, msg.data);
          return;
        }

        if (msg.type === 'rtc:speaking') {
          setRoomState((prev) =>
            prev
              ? {
                  ...prev,
                  players: prev.players.map((p) =>
                    p.id === msg.playerId ? { ...p, speaking: msg.speaking } : p
                  ),
                }
              : prev
          );
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        window.clearInterval(pingTimer);
        if (!closedByUnmount) {
          setErrorText(
            'No se pudo conectar al servidor multijugador. Comprueba que esté desplegado y que VITE_WS_URL apunte a él si la web está en Netlify.'
          );
          reconnectTimer = window.setTimeout(connect, 1400);
        }
      };
    };

    connect();
    return () => {
      closedByUnmount = true;
      window.clearInterval(pingTimer);
      window.clearTimeout(reconnectTimer);
      window.clearTimeout(hitmarkerTimerRef.current);
      window.clearTimeout(killBannerTimerRef.current);
      window.clearTimeout(damageFlashTimerRef.current);
      window.clearTimeout(empSlowTimerRef.current);
      window.clearInterval(flashDecayTimerRef.current);
      wsRef.current?.close();
    };
  }, []);

  const runBeforeEnteringMatch = useCallback((enterAction: () => void) => {
    if (AdManager.shouldTriggerCycleAd(profileRef.current.mapasJugados)) {
      pendingRoomJoinRef.current = enterAction;
      setView('pre_ad');
      AdManager.runPreMatchCycle((spot, total, secondsLeft) => {
        setAdProgress({ spot, total, secondsLeft });
      }).then(() => {
        const cur = profileRef.current;
        updateProfile({ ...cur, mapasJugados: 0 });
        pendingRoomJoinRef.current?.();
        pendingRoomJoinRef.current = null;
      });
    } else {
      enterAction();
    }
  }, [updateProfile]);

  const handleJoinRoom = useCallback(
    (roomId: string, password?: string) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        setErrorText('Conectando con el servidor multijugador... intenta en un segundo.');
        return;
      }
      const cur = profileRef.current;
      const nick = effectiveNickname();
      if (!cur.nickname.trim()) updateProfile({ ...cur, nickname: nick });
      pendingJoinPasswordRef.current = password;
      runBeforeEnteringMatch(() => {
        sendWs({
          type: 'room:join',
          roomId,
          password,
          nickname: nick,
          weaponId: profileRef.current.selectedPrimary,
          skinId: profileRef.current.equippedSkins[profileRef.current.selectedPrimary] || 'default',
          appearance: profileRef.current.appearance,
          damageUpgradeLevel: profileRef.current.damageUpgrades?.[profileRef.current.selectedPrimary] ?? 0,
        });
      });
    },
    [effectiveNickname, runBeforeEnteringMatch, sendWs, updateProfile]
  );

  // Auto-join open friend invite URL (?room=<id>) once connected and room list arrives
  useEffect(() => {
    if (!pendingInviteRoomId || inviteHandledRef.current || !wsConnected || view !== 'lobby') return;
    if (rooms.length === 0) return;

    const target = rooms.find((r) => r.id === pendingInviteRoomId);
    inviteHandledRef.current = true;
    if (!target) {
      setErrorText('La sala del enlace de invitación ya no está activa.');
      setPendingInviteRoomId(null);
      clearRoomUrlParam();
      return;
    }
    if (!target.hasPassword) {
      handleJoinRoom(target.id);
    }
  }, [pendingInviteRoomId, wsConnected, view, rooms, handleJoinRoom, clearRoomUrlParam]);

  const handleQuickPlay = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorText('Conectando con el servidor multijugador... intenta en un segundo.');
      return;
    }
    const nick = effectiveNickname();
    if (!profile.nickname.trim()) updateProfile({ ...profile, nickname: nick });
    pendingJoinPasswordRef.current = undefined;
    runBeforeEnteringMatch(() => {
      sendWs({
        type: 'room:quick_join',
        nickname: nick,
        weaponId: profileRef.current.selectedPrimary,
        skinId: profileRef.current.equippedSkins[profileRef.current.selectedPrimary] || 'default',
        appearance: profileRef.current.appearance,
        damageUpgradeLevel: profileRef.current.damageUpgrades?.[profileRef.current.selectedPrimary] ?? 0,
      });
    });
  };

  const handleCreateRoom = (payload: {
    name: string;
    mode: GameMode;
    mapId: MapId;
    password?: string;
    scoreLimit: number;
    timeLimitMin: number;
  }) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorText('Conectando con el servidor multijugador... intenta en un segundo.');
      return;
    }
    const nick = effectiveNickname();
    if (!profile.nickname.trim()) updateProfile({ ...profile, nickname: nick });
    pendingJoinPasswordRef.current = payload.password;
    runBeforeEnteringMatch(() => {
      sendWs({
        type: 'room:create',
        ...payload,
        nickname: nick,
        weaponId: profileRef.current.selectedPrimary,
        skinId: profileRef.current.equippedSkins[profileRef.current.selectedPrimary] || 'default',
        appearance: profileRef.current.appearance,
        damageUpgradeLevel: profileRef.current.damageUpgrades?.[profileRef.current.selectedPrimary] ?? 0,
      });
    });
  };

  const handleLeaveRoom = () => {
    activeRoomRef.current = null;
    pendingJoinPasswordRef.current = undefined;
    localPlayerIdRef.current = '';
    setLocalPlayerId('');
    setPendingInviteRoomId(null);
    clearRoomUrlParam();
    sendWs({ type: 'room:leave' });
    setRoomState(null);
    setLoadoutOpen(false);
    setScoreboardOpen(false);
    setChatOpen(false);
    engineRef.current?.setMode('title');
    engineRef.current?.setShowcaseFocus('lobby');
    engineRef.current?.loadMap('cargo_dock');
    setView('lobby');
  };

  const copyInviteLink = useCallback(async (roomId: string) => {
    const inviteUrl = `${window.location.origin}/?room=${encodeURIComponent(roomId)}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = inviteUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        return true;
      } catch {
        return false;
      }
    }
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full z-0" />

      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 text-center">
          <div className="max-w-md space-y-3">
            <h2 className="font-display text-xl font-bold text-white">Contexto WebGL suspendido</h2>
            <p className="text-sm text-slate-300">
              Tu navegador liberó temporalmente la GPU. Recarga la página para reanudar el motor 3D.
            </p>
          </div>
        </div>
      )}

      {view === 'lobby' && (
        <LobbyOverlay
          profile={profile}
          rooms={rooms}
          leaderboard={leaderboard}
          pingMs={pingMs}
          wsConnected={wsConnected}
          errorText={errorText}
          invitedRoomId={pendingInviteRoomId}
          onDismissInvite={() => {
            setPendingInviteRoomId(null);
            clearRoomUrlParam();
          }}
          onCopyInvite={copyInviteLink}
          onUpdateProfile={updateProfile}
          onRefreshRooms={() => sendWs({ type: 'lobby:list' })}
          onQuickPlay={handleQuickPlay}
          onJoinRoom={handleJoinRoom}
          onCreateRoom={handleCreateRoom}
          onOpenShop={() => setShowShop(true)}
          onPreviewMap={(mapId) => engineRef.current?.loadMap(mapId)}
          onPreviewShowcaseWeapon={(weaponId) =>
            engineRef.current?.setShowcaseLoadout(
              weaponId,
              profile.equippedSkins[weaponId] || 'default',
              profile.appearance
            )
          }
          onToggleCustomizer={(open) => engineRef.current?.setShowcaseFocus(open ? 'customizer' : 'lobby')}
        />
      )}

      {view === 'pre_ad' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6">
          <div className="w-full max-w-xl rounded-2xl border border-amber-500/40 bg-[#0b111e] p-6 text-center space-y-4 shadow-2xl">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Transición entre mapas (Ciclo cada 5 partidas)</span>
              <span className="font-mono-num text-amber-300 font-bold">
                Anuncio {adProgress.spot} de {adProgress.total} · {adProgress.secondsLeft}s
              </span>
            </div>

            <div
              id="webstrike-prematch-ad-slot"
              className="h-52 rounded-xl border border-slate-700 bg-slate-950 flex flex-col items-center justify-center p-4"
            >
              <img
                src="/assets/aistudio/image_643f0ca4.png"
                alt="WEB STRIKE Sponsor Slot"
                className="h-20 w-auto rounded mb-3 object-cover"
                referrerPolicy="no-referrer"
              />
              <p className="font-display text-base font-bold text-white">
                Espacio Publicitario Pre-Partida (AdManager)
              </p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm">
                Contenedor listo para AdSense / Poki / CrazyGames. Nunca interrumpe el combate activo.
              </p>
            </div>

            <p className="text-xs text-slate-400">
              Preparando arena... Entrarás automáticamente al terminar este breve corte.
            </p>
          </div>
        </div>
      )}

      {view === 'playing' && roomState && (
        <GameHUD
          profile={profile}
          activeSlot={activeSlot}
          localPlayerId={localPlayerId}
          localTeam={localTeam}
          roomState={roomState}
          hud={hud}
          pingMs={pingMs}
          killFeed={killFeed}
          killBanner={killBanner}
          chatMessages={chatMessages}
          chatOpen={chatOpen}
          scoreboardOpen={scoreboardOpen}
          loadoutOpen={loadoutOpen}
          hitmarker={hitmarker}
          damageFlash={damageFlash}
          flashAlpha={flashAlpha}
          empSlowed={empSlowed}
          mutedPeers={mutedPeers}
          onCloseChat={() => {
            setChatOpen(false);
            engineRef.current?.requestPointerLock();
          }}
          onSendChat={(channel, text) => sendWs({ type: 'chat:send', channel, text })}
          onSelectSlot={switchSlot}
          onSelectPrimary={(id: PrimaryWeaponId) => {
            const next = { ...profile, selectedPrimary: id };
            setActiveSlot(1);
            activeSlotRef.current = 1;
            updateProfile(next);
          }}
          onSelectPistol={(id: PistolId) => {
            const next = { ...profile, selectedPistol: id };
            setActiveSlot(2);
            activeSlotRef.current = 2;
            updateProfile(next);
          }}
          onSelectMeleeStyle={(style: MeleeStyle) => {
            const next = {
              ...profile,
              appearance: { ...profile.appearance, meleeStyle: style },
            };
            setActiveSlot(3);
            activeSlotRef.current = 3;
            updateProfile(next);
          }}
          onSelectGrenade={(grenadeId: GrenadeId) => {
            updateProfile({ ...profile, selectedGrenade: grenadeId });
          }}
          onVoteMap={(mapId) => sendWs({ type: 'match:vote', mapId })}
          onTogglePeerMute={(peerId) => {
            const muted = voiceRef.current?.togglePeerMute(peerId);
            setMutedPeers((prev) => {
              const next = new Set(prev);
              if (muted) next.add(peerId);
              else next.delete(peerId);
              return next;
            });
          }}
          onChangeVoiceMode={(mode: VoiceMode) => {
            updateProfile({ ...profile, voiceMode: mode });
          }}
          onToggleMasterMute={() => {
            updateProfile({ ...profile, masterMuted: !profile.masterMuted });
          }}
          onChangeSensitivity={(sens) => {
            updateProfile({ ...profile, sensitivity: sens });
          }}
          onRequestPointerLock={() => engineRef.current?.requestPointerLock()}
          onCloseLoadout={() => {
            setLoadoutOpen(false);
            engineRef.current?.requestPointerLock();
          }}
          onOpenLoadout={() => setLoadoutOpen(true)}
          onCopyInvite={() => copyInviteLink(roomState.roomId)}
          onLeaveRoom={handleLeaveRoom}
          onStartRoom={() => sendWs({ type: 'room:start' })}
          onChangeTeam={() => sendWs({ type: 'team:change' })}
          onTouchMovement={(x, z) => engineRef.current?.setTouchMovement(x, z)}
          onTouchFire={(held) => engineRef.current?.setTouchFire(held)}
          onTouchAds={(held) => engineRef.current?.setTouchAds(held)}
          onTouchJump={() => engineRef.current?.setTouchJump()}
          onTouchCrouch={(held) => engineRef.current?.setTouchCrouch(held)}
        />
      )}

      {showShop && (
        <ShopModal
          profile={profile}
          onUpdateProfile={updateProfile}
          onClose={() => setShowShop(false)}
        />
      )}
    </div>
  );
}
