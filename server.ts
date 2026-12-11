import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  collidesWithBlocks,
  getArchSubBoxes,
  getBarrelId,
  getMapBarrels,
  getMapDef,
  getSupportHeightAt,
  MAP_LIST,
} from './src/shared/maps.ts';
import { GRENADES, MODE_MAX_PLAYERS, WEAPONS } from './src/shared/weapons.ts';
import type {
  BarrelState,
  ClientMessage,
  GameMode,
  GrenadeEntity,
  GrenadeId,
  LootChestState,
  MapId,
  MapVoteOption,
  OperatorAppearance,
  PlayerSnapshot,
  RoomStatePayload,
  RoomSummary,
  ServerMessage,
  SkinId,
  Team,
  Vec3,
  WeaponId,
} from './src/shared/types.ts';

const PORT = process.env.NODE_ENV === 'production' ? Number(process.env.PORT || 3000) : 3000;
const BOT_NAMES = [
  'Viper', 'Kestrel', 'Apex', 'Cobalt', 'Talon', 'Rook', 'Mantis', 'Warden',
  'Pulse', 'Vector', 'Spectre', 'Onyx', 'Blitz', 'Drifter', 'Orion', 'Hawk',
];

function randomBotAppearance(team: Team): OperatorAppearance {
  const presets: OperatorAppearance[] =
    team === 'A'
      ? [
          {
            outfit: 'desert',
            helmet: 'beanie',
            visor: 'none',
            armor: 'specops',
            backpack: 'assault',
            meleeStyle: 'tactical',
            armorColor: '#5c5f43',
            glowColor: '#22d3ee',
          },
          {
            outfit: 'swat',
            helmet: 'tactical',
            visor: 'none',
            armor: 'specops',
            backpack: 'assault',
            meleeStyle: 'tactical',
            armorColor: '#4b5542',
            glowColor: '#22d3ee',
          },
          {
            outfit: 'mercenary',
            helmet: 'cap',
            visor: 'sunglasses',
            armor: 'recon',
            backpack: 'assault',
            meleeStyle: 'tactical',
            scarfColor: '#991b1b',
            armorColor: '#1e293b',
            glowColor: '#22d3ee',
          },
          {
            outfit: 'cyber',
            helmet: 'visor',
            visor: 'cyan',
            armor: 'exo',
            backpack: 'thruster',
            meleeStyle: 'tactical',
            armorColor: '#0284c7',
            glowColor: '#22d3ee',
          },
        ]
      : [
          {
            outfit: 'mercenary',
            helmet: 'cap',
            visor: 'sunglasses',
            armor: 'specops',
            backpack: 'assault',
            meleeStyle: 'tactical',
            scarfColor: '#b91c1c',
            armorColor: '#1f2937',
            glowColor: '#fb923c',
          },
          {
            outfit: 'swat',
            helmet: 'tactical',
            visor: 'nvg',
            armor: 'specops',
            backpack: 'assault',
            meleeStyle: 'tactical',
            armorColor: '#3f473a',
            glowColor: '#fb923c',
          },
          {
            outfit: 'desert',
            helmet: 'beanie',
            visor: 'none',
            armor: 'recon',
            backpack: 'assault',
            meleeStyle: 'tactical',
            armorColor: '#78573a',
            glowColor: '#fb923c',
          },
          {
            outfit: 'cyber',
            helmet: 'juggernaut',
            visor: 'cyber',
            armor: 'exo',
            backpack: 'blades',
            meleeStyle: 'tactical',
            armorColor: '#9a3412',
            glowColor: '#fb923c',
          },
        ];
  return presets[Math.floor(Math.random() * presets.length)];
}

interface ServerPlayer {
  id: string;
  name: string;
  team: Team;
  isBot: boolean;
  ws?: WebSocket;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouching: boolean;
  sliding: boolean;
  sprinting: boolean;
  ads: boolean;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnAt: number;
  spawnProtectionUntil: number;
  weaponId: WeaponId;
  damageUpgradeLevel: number;
  skinId: SkinId;
  appearance: OperatorAppearance;
  kills: number;
  deaths: number;
  lastShotAt: number;
  lastGrenadeAt: number;
  speaking: boolean;
  // Bot AI fields
  botTargetWp?: Vec3;
  botStrafeDir?: number;
  botStrafeFlipAt?: number;
  botBurnTickAt?: number;
  botEmpTickAt?: number;
  botVy?: number;
  botGrounded?: boolean;
  botSlideTimer?: number;
  botSlideCooldown?: number;
  botSlideDirX?: number;
  botSlideDirZ?: number;
  botJumpCooldown?: number;
  botPrimaryWeapon?: WeaponId;
  botMagAmmo?: number;
  botReloadUntil?: number;
  botLastKnownEnemy?: Vec3;
  botLastSeenAt?: number;
  botLastDamagedAt?: number;
  burnUntil: number;
  burnTickAt: number;
}

interface ServerBarrel {
  id: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  intact: boolean;
  respawnAt: number;
}

interface Room {
  id: string;
  name: string;
  mode: GameMode;
  mapId: MapId;
  password?: string;
  allowBots: boolean;
  ownerPlayerId?: string;
  scoreLimit: number;
  timeLimitSec: number;
  timeRemainingSec: number;
  scoreA: number;
  scoreB: number;
  phase: 'waiting' | 'playing' | 'voting';
  players: Map<string, ServerPlayer>;
  grenades: GrenadeEntity[];
  barrels: Map<string, ServerBarrel>;
  lootChest?: LootChestState;
  voteOptions: MapVoteOption[];
  votes: Map<string, MapId>;
  voteEndsAt: number;
  winnerTeam?: Team | 'DRAW';
  winnerPlayerId?: string;
  lastTickAt: number;
  lastBroadcastAt: number;
}

const rooms = new Map<string, Room>();
const globalPlayerStats = new Map<string, { name: string; kills: number; damage: number }>();
const clientRoomMap = new Map<WebSocket, { roomId: string; playerId: string }>();
const lobbyClients = new Set<WebSocket>();
let idCounter = 1;
function uid(prefix: string): string {
  return `${prefix}_${(idCounter++).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

// Collision helpers imported from ./src/shared/maps.ts for exact client-server parity

function rayIntersectsAABB(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  maxDist: number,
  bx: number, by: number, bz: number, bw: number, bh: number, bd: number
): number | null {
  const minX = bx - bw / 2;
  const maxX = bx + bw / 2;
  const minY = by;
  const maxY = by + bh;
  const minZ = bz - bd / 2;
  const maxZ = bz + bd / 2;

  let tmin = 0;
  let tmax = maxDist;

  const invX = dx !== 0 ? 1 / dx : 1e9;
  let t1 = (minX - ox) * invX;
  let t2 = (maxX - ox) * invX;
  if (t1 > t2) [t1, t2] = [t2, t1];
  tmin = Math.max(tmin, t1);
  tmax = Math.min(tmax, t2);
  if (tmin > tmax) return null;

  const invY = dy !== 0 ? 1 / dy : 1e9;
  t1 = (minY - oy) * invY;
  t2 = (maxY - oy) * invY;
  if (t1 > t2) [t1, t2] = [t2, t1];
  tmin = Math.max(tmin, t1);
  tmax = Math.min(tmax, t2);
  if (tmin > tmax) return null;

  const invZ = dz !== 0 ? 1 / dz : 1e9;
  t1 = (minZ - oz) * invZ;
  t2 = (maxZ - oz) * invZ;
  if (t1 > t2) [t1, t2] = [t2, t1];
  tmin = Math.max(tmin, t1);
  tmax = Math.min(tmax, t2);
  if (tmin > tmax) return null;

  return tmin;
}

function rayMapDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  mapId: MapId,
  intactBarrels?: Set<string>
): number {
  const map = getMapDef(mapId);
  let closest = maxDist;
  // Ground plane
  if (dy < -0.0001) {
    const tGround = -oy / dy;
    if (tGround > 0 && tGround < closest) closest = tGround;
  }
  for (let i = 0; i < map.blocks.length; i++) {
    const b = map.blocks[i];
    if (b.kind === 'ramp') continue;
    if (b.kind === 'barrel' && intactBarrels && !intactBarrels.has(getBarrelId(i))) {
      continue;
    }
    if (b.kind === 'arch') {
      for (const sub of getArchSubBoxes(b)) {
        const t = rayIntersectsAABB(ox, oy, oz, dx, dy, dz, closest, sub.x, sub.y, sub.z, sub.w, sub.h, sub.d);
        if (t !== null && t < closest) {
          closest = t;
        }
      }
      continue;
    }
    const t = rayIntersectsAABB(ox, oy, oz, dx, dy, dz, closest, b.x, b.y, b.z, b.w, b.h, b.d);
    if (t !== null && t < closest) {
      closest = t;
    }
  }
  return closest;
}

function initRoomBarrels(room: Room) {
  room.barrels.clear();
  for (const { id, block } of getMapBarrels(room.mapId)) {
    room.barrels.set(id, {
      id,
      x: block.x,
      y: block.y,
      z: block.z,
      hp: 40,
      maxHp: 40,
      intact: true,
      respawnAt: 0,
    });
  }
}

function getIntactBarrelSet(room: Room): Set<string> {
  const set = new Set<string>();
  for (const b of room.barrels.values()) {
    if (b.intact) set.add(b.id);
  }
  return set;
}

function explodeBarrel(room: Room, barrelId: string, attacker?: ServerPlayer) {
  const barrel = room.barrels.get(barrelId);
  if (!barrel || !barrel.intact) return;
  barrel.intact = false;
  barrel.hp = 0;
  barrel.respawnAt = Date.now() + 18000;

  broadcastRoom(room, {
    type: 'barrel:exploded',
    barrelId: barrel.id,
    x: barrel.x,
    y: barrel.y,
    z: barrel.z,
  });

  const radius = 7.5;
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    const d = Math.hypot(p.x - barrel.x, p.y + 0.8 - (barrel.y + 0.7), p.z - barrel.z);
    if (d <= radius) {
      const dmg = Math.max(24, 95 * (1 - (d / radius) * 0.7));
      applyDamage(room, attacker, p, dmg, 'Barril Explosivo', false);
      p.burnUntil = Date.now() + 4500;
      p.burnTickAt = Date.now() + 600;
    }
  }

  // Chain-detonate nearby intact barrels
  for (const other of room.barrels.values()) {
    if (!other.intact || other.id === barrel.id) continue;
    const d = Math.hypot(other.x - barrel.x, other.y - barrel.y, other.z - barrel.z);
    if (d <= 5.5) {
      explodeBarrel(room, other.id, attacker);
    }
  }
}

function getSpawnPoint(mapId: MapId, team: Team, indexOffset = 0): Vec3 {
  const map = getMapDef(mapId);
  const list = team === 'A' ? map.spawnsA : map.spawnsB;
  const chosen = list[Math.abs(indexOffset) % list.length];
  return {
    x: chosen.x + (Math.random() - 0.5) * 1.4,
    y: chosen.y,
    z: chosen.z + (Math.random() - 0.5) * 1.4,
  };
}

function sendTo(ws: WebSocket | undefined, msg: ServerMessage) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: Room, msg: ServerMessage, excludePlayerId?: string) {
  const raw = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (!p.isBot && p.ws && p.id !== excludePlayerId && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(raw);
    }
  }
}

function broadcastLobbyRooms() {
  if (lobbyClients.size === 0) return;
  const raw = JSON.stringify({ type: 'lobby:rooms', rooms: getRoomSummaries() } satisfies ServerMessage);
  const leaderboardRaw = JSON.stringify({
    type: 'lobby:leaderboard',
    entries: getLeaderboard(),
  } satisfies ServerMessage);
  for (const ws of lobbyClients) {
    if (!clientRoomMap.has(ws) && ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
      ws.send(leaderboardRaw);
    }
  }
}

function getLeaderboard(): Array<{ id: string; name: string; kills: number; damage: number }> {
  return Array.from(globalPlayerStats.entries())
    .map(([id, stats]) => ({ id, ...stats }))
    .sort((a, b) => b.kills - a.kills || b.damage - a.damage)
    .slice(0, 50);
}

function reconcileBots(room: Room) {
  if (!room.allowBots || room.mode === 'ffa') return;

  const maxPerTeam = MODE_MAX_PLAYERS[room.mode] / 2;
  const realA: ServerPlayer[] = [];
  const realB: ServerPlayer[] = [];
  const botsA: ServerPlayer[] = [];
  const botsB: ServerPlayer[] = [];

  for (const p of room.players.values()) {
    if (p.team === 'A') {
      (p.isBot ? botsA : realA).push(p);
    } else {
      (p.isBot ? botsB : realB).push(p);
    }
  }

  const usedNames = new Set(Array.from(room.players.values()).map((p) => p.name));
  const pickBotName = () => {
    for (const n of BOT_NAMES) {
      if (!usedNames.has(n)) {
        usedNames.add(n);
        return `${n} [BOT]`;
      }
    }
    return `Unit-${Math.floor(Math.random() * 90 + 10)} [BOT]`;
  };

  const adjustTeam = (team: Team, reals: ServerPlayer[], bots: ServerPlayer[]) => {
    const needed = Math.max(0, maxPerTeam - reals.length);
    while (bots.length > needed) {
      const removed = bots.pop()!;
      room.players.delete(removed.id);
    }
    const botWeapons: WeaponId[] = [
      'ar',
      'burst_rifle',
      'smg',
      'lmg',
      'shotgun',
      'auto_shotgun',
      'sniper',
      'arctic_sniper',
      'nova_rifle',
      'phase_carbine',
      'scorch_lmg',
      'pistol',
      'revolver',
      'heavy_pistol',
      'pulse_pistol',
      'rail_pistol',
      'shock_pistol',
      'nova_revolver',
    ];
    while (bots.length < needed) {
      const id = uid('bot');
      const spawn = getSpawnPoint(room.mapId, team, bots.length);
      const primaryW = botWeapons[Math.floor(Math.random() * botWeapons.length)];
      const bot: ServerPlayer = {
        id,
        name: pickBotName(),
        team,
        isBot: true,
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        yaw: team === 'A' ? -Math.PI / 2 : Math.PI / 2,
        pitch: 0,
        crouching: false,
        sliding: false,
        sprinting: false,
        ads: false,
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnAt: 0,
        spawnProtectionUntil: 0,
        weaponId: primaryW,
        damageUpgradeLevel: 0,
        skinId: 'default',
        appearance: randomBotAppearance(team),
        kills: 0,
        deaths: 0,
        lastShotAt: 0,
        lastGrenadeAt: 0,
        speaking: false,
        botStrafeDir: Math.random() > 0.5 ? 1 : -1,
        botStrafeFlipAt: Date.now() + 1500,
        botVy: 0,
        botGrounded: true,
        botSlideTimer: 0,
        botSlideCooldown: 1.0 + Math.random() * 2.5,
        botSlideDirX: 0,
        botSlideDirZ: 0,
        botJumpCooldown: Math.random() * 1.5,
        botPrimaryWeapon: primaryW,
        botMagAmmo: WEAPONS[primaryW].magSize,
        botReloadUntil: 0,
        botLastSeenAt: 0,
        botLastDamagedAt: 0,
        burnUntil: 0,
        burnTickAt: 0,
      };
      room.players.set(id, bot);
      bots.push(bot);
    }
  };

  adjustTeam('A', realA, botsA);
  adjustTeam('B', realB, botsB);
}

function createRoom(opts: {
  name: string;
  mode: GameMode;
  mapId: MapId;
  password?: string;
  allowBots?: boolean;
  waiting?: boolean;
  scoreLimit?: number;
  timeLimitMin?: number;
}): Room {
  const id = uid('room');
  const timeLimitSec = Math.max(120, Math.min(900, (opts.timeLimitMin ?? 5) * 60));
  const room: Room = {
    id,
    name: opts.name.trim().slice(0, 32) || 'Sala Táctica',
    mode: opts.mode,
    mapId: opts.mapId,
    password: opts.password?.trim() || undefined,
    allowBots: opts.allowBots ?? false,
    scoreLimit: opts.scoreLimit ?? (opts.mode === '2v2' ? 20 : opts.mode === '4v4' ? 35 : 50),
    timeLimitSec,
    timeRemainingSec: timeLimitSec,
    scoreA: 0,
    scoreB: 0,
    phase: opts.waiting ? 'waiting' : 'playing',
    players: new Map(),
    grenades: [],
    barrels: new Map(),
    lootChest: getMapDef(opts.mapId).lootChest
      ? { id: 'legendary_chest', ...getMapDef(opts.mapId).lootChest!, opened: false }
      : undefined,
    voteOptions: [],
    votes: new Map(),
    voteEndsAt: 0,
    lastTickAt: Date.now(),
    lastBroadcastAt: 0,
  };
  initRoomBarrels(room);
  reconcileBots(room);
  rooms.set(id, room);
  return room;
}

// Seed 3 active public rooms immediately
createRoom({ name: 'Cargo Dock Oficial', mode: '4v4', mapId: 'cargo_dock', allowBots: true, scoreLimit: 35, timeLimitMin: 5 });
createRoom({ name: 'Cyber Arena Rápida', mode: '2v2', mapId: 'cyber_grid', allowBots: true, scoreLimit: 20, timeLimitMin: 4 });
createRoom({ name: 'Batalla Total 6v6', mode: '6v6', mapId: 'desert_outpost', allowBots: true, scoreLimit: 50, timeLimitMin: 6 });

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const r of rooms.values()) {
    let realPlayers = 0;
    let botCount = 0;
    for (const p of r.players.values()) {
      if (p.isBot) botCount++;
      else realPlayers++;
    }
    list.push({
      id: r.id,
      name: r.name,
      mode: r.mode,
      mapId: r.mapId,
      mapName: getMapDef(r.mapId).name,
      realPlayers,
      botCount,
      maxPlayers: MODE_MAX_PLAYERS[r.mode],
      hasPassword: Boolean(r.password),
      scoreA: r.scoreA,
      scoreB: r.scoreB,
      scoreLimit: r.scoreLimit,
      timeRemainingSec: Math.ceil(r.timeRemainingSec),
      phase: r.phase,
    });
  }
  return list;
}

function toRoomStatePayload(room: Room): RoomStatePayload {
  const players: PlayerSnapshot[] = [];
  for (const p of room.players.values()) {
    players.push({
      id: p.id,
      name: p.name,
      team: p.team,
      isBot: p.isBot,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      pitch: p.pitch,
      crouching: p.crouching,
      sliding: p.sliding,
      sprinting: p.sprinting,
      ads: p.ads,
      hp: Math.max(0, Math.round(p.hp)),
      maxHp: p.maxHp,
      alive: p.alive,
      spawnProtectionRemainingMs: Math.max(0, p.spawnProtectionUntil - Date.now()),
      weaponId: p.weaponId,
      damageUpgradeLevel: p.damageUpgradeLevel,
      skinId: p.skinId,
      appearance: p.appearance,
      kills: p.kills,
      deaths: p.deaths,
      speaking: p.speaking,
    });
  }

  // Recompute live vote counts
  const voteOptions = room.voteOptions.map((opt) => {
    let count = 0;
    for (const v of room.votes.values()) {
      if (v === opt.mapId) count++;
    }
    return { ...opt, votes: count };
  });

  const barrels: BarrelState[] = Array.from(room.barrels.values()).map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    z: b.z,
    intact: b.intact,
  }));

  return {
    roomId: room.id,
    roomName: room.name,
    ownerPlayerId: room.ownerPlayerId,
    mode: room.mode,
    mapId: room.mapId,
    phase: room.phase,
    scoreA: room.scoreA,
    scoreB: room.scoreB,
    scoreLimit: room.scoreLimit,
    timeRemainingSec: Math.max(0, Math.ceil(room.timeRemainingSec)),
    players,
    grenades: room.grenades,
    barrels,
    lootChest: room.lootChest,
    voteOptions: room.phase === 'voting' ? voteOptions : undefined,
    voteRemainingSec: room.phase === 'voting' ? Math.max(0, Math.ceil((room.voteEndsAt - Date.now()) / 1000)) : undefined,
    winnerTeam: room.winnerTeam,
    winnerPlayerId: room.winnerPlayerId,
    serverTime: Date.now(),
  };
}

function applyDamage(
  room: Room,
  attacker: ServerPlayer | undefined,
  victim: ServerPlayer,
  damage: number,
  weaponLabel: string,
  headshot: boolean
) {
  if (!victim.alive || room.phase !== 'playing' || Date.now() < victim.spawnProtectionUntil) return;
  victim.hp -= damage;
  if (attacker && !attacker.isBot) {
    const stats = globalPlayerStats.get(attacker.id) ?? {
      name: attacker.name,
      kills: 0,
      damage: 0,
    };
    stats.name = attacker.name;
    stats.damage += Math.round(damage);
    globalPlayerStats.set(attacker.id, stats);
  }
  if (victim.isBot) {
    victim.botLastDamagedAt = Date.now();
    if (attacker && isEnemy(room, attacker, victim) && attacker.alive) {
      victim.botLastKnownEnemy = { x: attacker.x, y: attacker.y, z: attacker.z };
      victim.botLastSeenAt = Date.now();
    }
  }

  if (!victim.isBot) {
    sendTo(victim.ws, {
      type: 'player:damaged',
      attackerName: attacker?.name || 'Zona de daño',
      damage: Math.round(damage),
      hp: Math.max(0, Math.round(victim.hp)),
    });
  }

  const killed = victim.hp <= 0;
  if (killed) {
    victim.hp = 0;
    victim.alive = false;
    victim.deaths += 1;
    victim.respawnAt = Date.now() + 2600;
    if (attacker && attacker.id !== victim.id && isEnemy(room, attacker, victim)) {
      attacker.kills += 1;
      if (!attacker.isBot) {
        const stats = globalPlayerStats.get(attacker.id);
        if (stats) stats.kills += 1;
      }
      if (room.mode !== 'ffa') {
        if (attacker.team === 'A') room.scoreA += 1;
        else room.scoreB += 1;
      }
    }

    broadcastRoom(room, {
      type: 'killfeed:event',
      item: {
        id: uid('kf'),
        killerName: attacker?.name || 'Ambiente',
        killerTeam: attacker?.team || victim.team,
        victimName: victim.name,
        victimTeam: victim.team,
        weaponLabel,
        headshot,
        timestamp: Date.now(),
      },
    });
  }

  if (attacker && !attacker.isBot && isEnemy(room, attacker, victim)) {
    const coinsEarned = killed ? (headshot ? 25 : 15) : 0;
    sendTo(attacker.ws, {
      type: 'player:hit_confirm',
      damage: Math.round(damage),
      killed,
      headshot,
      coinsEarned,
      victimName: victim.name,
    });
  }

  // Check score limit win condition
  if (
    (room.mode === 'ffa' && attacker?.kills !== undefined && attacker.kills >= room.scoreLimit) ||
    (room.mode !== 'ffa' && (room.scoreA >= room.scoreLimit || room.scoreB >= room.scoreLimit))
  ) {
    endMatch(room);
  }
}

function isEnemy(room: Room, first: ServerPlayer, second: ServerPlayer): boolean {
  return first.id !== second.id && (room.mode === 'ffa' || first.team !== second.team);
}

function endMatch(room: Room) {
  if (room.phase === 'voting') return;
  room.phase = 'voting';
  room.voteEndsAt = Date.now() + 15000;
  room.votes.clear();
  room.winnerPlayerId = undefined;
  if (room.mode === 'ffa') {
    const players = Array.from(room.players.values()).filter((p) => !p.isBot);
    const topKills = Math.max(0, ...players.map((p) => p.kills));
    const leaders = players.filter((p) => p.kills === topKills);
    room.winnerPlayerId = leaders.length === 1 ? leaders[0].id : undefined;
    room.winnerTeam = room.winnerPlayerId ? leaders[0].team : 'DRAW';
  } else {
    room.winnerTeam = room.scoreA > room.scoreB ? 'A' : room.scoreB > room.scoreA ? 'B' : 'DRAW';
  }

  // Pick 3 random distinct maps
  const shuffled = [...MAP_LIST].sort(() => Math.random() - 0.5);
  room.voteOptions = shuffled.slice(0, 3).map((m) => ({
    mapId: m.id,
    name: m.name,
    subtitle: m.subtitle,
    votes: 0,
  }));

  for (const p of room.players.values()) {
    if (!p.isBot) {
      const won = room.mode === 'ffa' ? room.winnerPlayerId === p.id : room.winnerTeam === p.team;
      const coinsEarned = 40 + (won ? 35 : 0);
      sendTo(p.ws, {
        type: 'match:ended',
        winnerTeam: room.winnerTeam,
        winnerPlayerId: room.winnerPlayerId,
        coinsEarned,
        voteOptions: room.voteOptions,
      });
    }
  }
}

function startNextMap(room: Room) {
  // Determine highest voted map
  const tally = new Map<MapId, number>();
  for (const opt of room.voteOptions) tally.set(opt.mapId, 0);
  for (const mapId of room.votes.values()) {
    tally.set(mapId, (tally.get(mapId) || 0) + 1);
  }
  let bestMap: MapId = room.voteOptions[0]?.mapId || 'cargo_dock';
  let bestCount = -1;
  for (const [mId, c] of tally.entries()) {
    if (c > bestCount) {
      bestCount = c;
      bestMap = mId;
    }
  }

  room.mapId = bestMap;
  room.phase = 'playing';
  room.scoreA = 0;
  room.scoreB = 0;
  room.timeRemainingSec = room.timeLimitSec;
  room.grenades = [];
  room.winnerTeam = undefined;
  room.winnerPlayerId = undefined;
  room.voteOptions = [];
  room.votes.clear();
  initRoomBarrels(room);
  const chestPosition = getMapDef(room.mapId).lootChest;
  room.lootChest = chestPosition
    ? { id: 'legendary_chest', ...chestPosition, opened: false }
    : undefined;

  let idxA = 0;
  let idxB = 0;
  for (const p of room.players.values()) {
    const sp = getSpawnPoint(room.mapId, p.team, p.team === 'A' ? idxA++ : idxB++);
    p.x = sp.x;
    p.y = sp.y;
    p.z = sp.z;
    p.hp = p.maxHp;
    p.alive = true;
    p.spawnProtectionUntil = p.isBot ? 0 : Date.now() + 15000;
    p.kills = 0;
    p.deaths = 0;
    p.botTargetWp = undefined;
  }

  broadcastRoom(room, {
    type: 'match:map_changed',
    mapId: room.mapId,
    state: toRoomStatePayload(room),
  });
  broadcastLobbyRooms();
}

function turnAngleToward(current: number, target: number, maxStep: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

function stepBots(room: Room, dt: number, now: number) {
  const map = getMapDef(room.mapId);
  const intactBarrels = getIntactBarrelSet(room);
  const allPlayers = Array.from(room.players.values());

  const startBotSlide = (bot: ServerPlayer, dirX: number, dirZ: number) => {
    const len = Math.hypot(dirX, dirZ) || 1;
    bot.botSlideDirX = dirX / len;
    bot.botSlideDirZ = dirZ / len;
    bot.botSlideTimer = 0.58;
    bot.botSlideCooldown = 2.2 + Math.random() * 2.2;
    bot.sliding = true;
    bot.crouching = false;
    bot.sprinting = false;
  };

  for (const bot of allPlayers) {
    if (!bot.isBot || !bot.alive) continue;

    if (!bot.botPrimaryWeapon) bot.botPrimaryWeapon = bot.weaponId;
    if (bot.botMagAmmo === undefined) bot.botMagAmmo = WEAPONS[bot.weaponId].magSize;
    bot.botSlideCooldown = Math.max(0, (bot.botSlideCooldown || 0) - dt);
    bot.botJumpCooldown = Math.max(0, (bot.botJumpCooldown || 0) - dt);

    // Reload completion check
    if (bot.botReloadUntil && now >= bot.botReloadUntil) {
      bot.botReloadUntil = 0;
      bot.weaponId = bot.botPrimaryWeapon;
      bot.botMagAmmo = WEAPONS[bot.weaponId].magSize;
    }

    // Find nearest visible enemy
    let closestEnemy: ServerPlayer | null = null;
    let closestDist = 9999;
    let hasLOS = false;

    for (const other of allPlayers) {
      if (!other.alive || !isEnemy(room, bot, other)) continue;
      const dx = other.x - bot.x;
      const dy = (other.y + 1.45) - (bot.y + 1.5);
      const dz = other.z - bot.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < closestDist) {
        const wallDist = rayMapDistance(
          bot.x,
          bot.y + 1.5,
          bot.z,
          dx / (dist || 1),
          dy / (dist || 1),
          dz / (dist || 1),
          dist,
          room.mapId,
          intactBarrels
        );
        if (wallDist >= dist - 0.38) {
          closestDist = dist;
          closestEnemy = other;
          hasLOS = true;
        }
      }
    }

    if (now > (bot.botStrafeFlipAt || 0)) {
      bot.botStrafeDir = Math.random() > 0.5 ? 1 : -1;
      bot.botStrafeFlipAt = now + 750 + Math.random() * 1300;
    }

    let wishMoveX = 0;
    let wishMoveZ = 0;
    let moveSpeed = 6.2;

    if (closestEnemy && hasLOS && closestDist < 76) {
      bot.botLastKnownEnemy = { x: closestEnemy.x, y: closestEnemy.y, z: closestEnemy.z };
      bot.botLastSeenAt = now;

      const dx = closestEnemy.x - bot.x;
      const dz = closestEnemy.z - bot.z;
      const horiz = Math.hypot(dx, dz) || 1;
      const targetYaw = Math.atan2(-dx, -dz);
      bot.yaw = turnAngleToward(bot.yaw, targetYaw, 9.2 * dt);
      bot.pitch = Math.atan2((closestEnemy.y + 1.25) - (bot.y + 1.5), horiz);

      // Melee range check -> swap to knife and slash!
      if (closestDist < 2.65) {
        bot.weaponId = 'knife';
        bot.ads = false;
        bot.crouching = false;
        bot.sprinting = true;
        wishMoveX = dx / horiz;
        wishMoveZ = dz / horiz;
        moveSpeed = 8.4;

        if (now - bot.lastShotAt >= 480) {
          bot.lastShotAt = now;
          const heavy = Math.random() < 0.35;
          applyDamage(room, bot, closestEnemy, heavy ? 70 : 45, 'Armas Blancas', false);
          broadcastRoom(room, {
            type: 'player:shot_fx',
            shooterId: bot.id,
            weaponId: 'knife',
            origin: { x: bot.x, y: bot.y + 1.4, z: bot.z },
            endPoint: { x: closestEnemy.x, y: closestEnemy.y + 1.15, z: closestEnemy.z },
            hitPlayerId: closestEnemy.id,
          });
        }
      } else {
        // Restore primary/sidearm if coming out of melee
        if (bot.weaponId === 'knife') {
          bot.weaponId = bot.botReloadUntil ? 'pistol' : bot.botPrimaryWeapon;
        }

        // Tactical grenade throw (direct or area denial)
        if (closestDist > 10 && closestDist < 29 && now - bot.lastGrenadeAt > 11000 && Math.random() < 0.045) {
          bot.lastGrenadeAt = now;
          const gTypes: GrenadeId[] = ['frag', 'smoke', 'incendiary', 'flash', 'plasma', 'cluster'];
          const gType = gTypes[Math.floor(Math.random() * gTypes.length)];
          const def = GRENADES[gType];
          room.grenades.push({
            id: uid('g'),
            type: gType,
            ownerId: bot.id,
            team: bot.team,
            x: bot.x,
            y: bot.y + 1.45,
            z: bot.z,
            vx: (dx / horiz) * Math.min(18, Math.max(9.5, horiz * 0.72)),
            vy: 4.8,
            vz: (dz / horiz) * Math.min(18, Math.max(9.5, horiz * 0.72)),
            detonated: false,
            detonateAt: now + def.fuseMs,
            expireAt: now + def.fuseMs + def.durationMs,
          });
        }

        const primaryWeapon = WEAPONS[bot.weaponId];
        const desiredRange =
          bot.weaponId === 'shotgun' || bot.weaponId === 'auto_shotgun'
            ? 9
            : bot.weaponId === 'sniper' || bot.weaponId === 'arctic_sniper'
              ? 27
              : bot.weaponId === 'pistol' || bot.weaponId === 'revolver' || bot.weaponId === 'heavy_pistol'
                ? 13
                : 16;

        const fwdX = dx / horiz;
        const fwdZ = dz / horiz;
        const rightX = -fwdZ;
        const rightZ = fwdX;
        const strafe = bot.botStrafeDir || 1;
        const fwdFactor = closestDist > desiredRange ? 0.95 : closestDist < desiredRange * 0.55 ? -0.65 : 0.2;

        wishMoveX = fwdX * fwdFactor + rightX * strafe * 0.85;
        wishMoveZ = fwdZ * fwdFactor + rightZ * strafe * 0.85;
        const wishLen = Math.hypot(wishMoveX, wishMoveZ) || 1;
        wishMoveX /= wishLen;
        wishMoveZ /= wishLen;

        // Trigger tactical combat slide when under fire, closing in, or strafe-peeking!
        const recentlyHit = now - (bot.botLastDamagedAt || 0) < 950;
        if (
          bot.botGrounded &&
          (bot.botSlideTimer || 0) <= 0 &&
          (bot.botSlideCooldown || 0) <= 0 &&
          ((recentlyHit && Math.random() < 0.28) ||
            (closestDist > 7 && closestDist < 24 && Math.random() < 0.055))
        ) {
          startBotSlide(bot, wishMoveX, wishMoveZ);
        }

        // Occasional combat jump / dodge
        if (
          bot.botGrounded &&
          (bot.botJumpCooldown || 0) <= 0 &&
          ((bot.sliding && Math.random() < 0.08) || (closestDist < 19 && Math.random() < 0.024))
        ) {
          bot.botVy = bot.sliding ? 8.3 : 7.5;
          bot.botGrounded = false;
          bot.botSlideTimer = 0;
          bot.sliding = false;
          bot.botJumpCooldown = 1.8 + Math.random() * 1.8;
        }

        bot.sprinting = !bot.sliding && closestDist > desiredRange + 4;
        bot.ads = !bot.sliding && !bot.sprinting && closestDist > 12;
        bot.crouching = !bot.sliding && closestDist > 16 && closestDist < 34 && Math.sin(now * 0.0024 + bot.x) > 0.45;
        moveSpeed = bot.crouching ? 3.8 : bot.sprinting ? 8.2 : 5.6;

        // Check if an intact explosive barrel is right next to the enemy!
        let targetBarrel: ServerBarrel | null = null;
        for (const barrel of room.barrels.values()) {
          if (!barrel.intact) continue;
          const bToEnemy = Math.hypot(barrel.x - closestEnemy.x, barrel.z - closestEnemy.z);
          if (bToEnemy <= 5.4) {
            const bDx = barrel.x - bot.x;
            const bDy = (barrel.y + 0.6) - (bot.y + 1.5);
            const bDz = barrel.z - bot.z;
            const bDist = Math.hypot(bDx, bDy, bDz) || 1;
            const bWall = rayMapDistance(bot.x, bot.y + 1.5, bot.z, bDx / bDist, bDy / bDist, bDz / bDist, bDist, room.mapId, intactBarrels);
            if (bWall >= bDist - 0.5) {
              targetBarrel = barrel;
              break;
            }
          }
        }

        // Handle magazine & reloading / sidearm swap
        if ((bot.botMagAmmo ?? 0) <= 0 && !bot.botReloadUntil) {
          if (closestDist < 15 && bot.weaponId !== 'pistol') {
            bot.weaponId = 'pistol';
            bot.botMagAmmo = WEAPONS.pistol.magSize;
          } else {
            bot.botReloadUntil = now + primaryWeapon.reloadMs;
          }
        }

        // Fire weapon if not mid-reload
        const activeWeapon = WEAPONS[bot.weaponId];
        const botFireCooldown = Math.max(activeWeapon.fireRateMs * 1.85, 195);
        if (!bot.botReloadUntil && now - bot.lastShotAt >= botFireCooldown) {
          bot.lastShotAt = now;
          bot.botMagAmmo = Math.max(0, (bot.botMagAmmo ?? activeWeapon.magSize) - 1);

          const aimTargetX = targetBarrel ? targetBarrel.x : closestEnemy.x;
          const aimTargetY = targetBarrel ? targetBarrel.y + 0.6 : closestEnemy.y + 1.25;
          const aimTargetZ = targetBarrel ? targetBarrel.z : closestEnemy.z;
          const tdx = aimTargetX - bot.x;
          const tdy = aimTargetY - (bot.y + 1.5);
          const tdz = aimTargetZ - bot.z;
          const tDist = Math.hypot(tdx, tdy, tdz) || 1;

          const spread =
            (bot.sliding ? 0.085 : bot.ads ? 0.042 : 0.068) *
            (bot.weaponId === 'sniper' || bot.weaponId === 'arctic_sniper' ? 0.65 : 1.0);
          const aimDx = tdx / tDist + (Math.random() - 0.5) * spread;
          const aimDy = tdy / tDist + (Math.random() - 0.5) * spread;
          const aimDz = tdz / tDist + (Math.random() - 0.5) * spread;
          const len = Math.hypot(aimDx, aimDy, aimDz) || 1;
          const ndx = aimDx / len;
          const ndy = aimDy / len;
          const ndz = aimDz / len;

          const wallHitDist = rayMapDistance(
            bot.x,
            bot.y + 1.5,
            bot.z,
            ndx,
            ndy,
            ndz,
            activeWeapon.range,
            room.mapId,
            intactBarrels
          );

          let hitEnemy = false;
          let hitBarrel = false;
          let endDist = wallHitDist;

          if (targetBarrel) {
            const bProj = (targetBarrel.x - bot.x) * ndx + (targetBarrel.y + 0.6 - (bot.y + 1.5)) * ndy + (targetBarrel.z - bot.z) * ndz;
            if (bProj > 0 && bProj <= wallHitDist + 0.6 && bProj < activeWeapon.range) {
              const bx = bot.x + ndx * bProj - targetBarrel.x;
              const by = bot.y + 1.5 + ndy * bProj - (targetBarrel.y + 0.6);
              const bz = bot.z + ndz * bProj - targetBarrel.z;
              if (Math.hypot(bx, bz) < 0.72 && Math.abs(by) < 0.9) {
                hitBarrel = true;
                endDist = bProj;
                targetBarrel.hp -= activeWeapon.damage;
                if (targetBarrel.hp <= 0) {
                  explodeBarrel(room, targetBarrel.id, bot);
                } else {
                  broadcastRoom(room, {
                    type: 'barrel:hit',
                    barrelId: targetBarrel.id,
                    x: targetBarrel.x,
                    y: targetBarrel.y,
                    z: targetBarrel.z,
                    hpPct: Math.max(0, targetBarrel.hp / targetBarrel.maxHp),
                  });
                }
              }
            }
          }

          if (!hitBarrel) {
            const toEx = closestEnemy.x - bot.x;
            const toEy = (closestEnemy.y + 1.1) - (bot.y + 1.5);
            const toEz = closestEnemy.z - bot.z;
            const proj = toEx * ndx + toEy * ndy + toEz * ndz;
            if (proj > 0 && proj < wallHitDist && proj < activeWeapon.range) {
              const px = bot.x + ndx * proj - closestEnemy.x;
              const py = bot.y + 1.5 + ndy * proj - (closestEnemy.y + 1.0);
              const pz = bot.z + ndz * proj - closestEnemy.z;
              if (Math.hypot(px, pz) < 0.58 && Math.abs(py) < 0.95) {
                hitEnemy = true;
                endDist = proj;
                const isHs = Math.abs(py - 0.5) < 0.25 && Math.random() < 0.25;
                const dmg =
                  activeWeapon.damage *
                  (bot.weaponId === 'shotgun' || bot.weaponId === 'auto_shotgun' ? 2.15 : 0.74) *
                  (isHs ? 1.4 : 1.0);
                applyDamage(room, bot, closestEnemy, dmg, activeWeapon.shortName, isHs);
              }
            }
          }

          broadcastRoom(room, {
            type: 'player:shot_fx',
            shooterId: bot.id,
            weaponId: bot.weaponId,
            origin: { x: bot.x, y: bot.y + 1.45, z: bot.z },
            endPoint: {
              x: bot.x + ndx * endDist,
              y: bot.y + 1.5 + ndy * endDist,
              z: bot.z + ndz * endDist,
            },
            hitPlayerId: hitEnemy ? closestEnemy.id : undefined,
          });
        }
      }
    } else {
      // No immediate LOS: pursue last known enemy briefly OR patrol map waypoints aggressively
      if (bot.weaponId === 'knife') {
        bot.weaponId = bot.botPrimaryWeapon;
      }
      if ((bot.botMagAmmo ?? 0) < WEAPONS[bot.botPrimaryWeapon].magSize * 0.45 && !bot.botReloadUntil) {
        bot.botReloadUntil = now + WEAPONS[bot.botPrimaryWeapon].reloadMs;
      }

      const chasingLastKnown = Boolean(bot.botLastKnownEnemy && now - (bot.botLastSeenAt || 0) < 3500);
      const navTarget = chasingLastKnown
        ? bot.botLastKnownEnemy!
        : (() => {
            if (!bot.botTargetWp || Math.hypot(bot.botTargetWp.x - bot.x, bot.botTargetWp.z - bot.z) < 2.8) {
              bot.botTargetWp = map.waypoints[Math.floor(Math.random() * map.waypoints.length)];
            }
            return bot.botTargetWp;
          })();

      const dx = navTarget.x - bot.x;
      const dz = navTarget.z - bot.z;
      const dist = Math.hypot(dx, dz) || 1;
      const targetYaw = Math.atan2(-dx, -dz);
      bot.yaw = turnAngleToward(bot.yaw, targetYaw, 6.8 * dt);
      bot.pitch = 0;
      bot.ads = false;
      bot.crouching = false;

      wishMoveX = dx / dist;
      wishMoveZ = dz / dist;

      // Sprint & occasional tactical slide while rotating through lanes
      if (
        bot.botGrounded &&
        (bot.botSlideTimer || 0) <= 0 &&
        (bot.botSlideCooldown || 0) <= 0 &&
        dist > 7 &&
        Math.random() < 0.032
      ) {
        startBotSlide(bot, wishMoveX, wishMoveZ);
      }

      bot.sprinting = !bot.sliding;
      moveSpeed = chasingLastKnown ? 8.8 : 7.6;

      // Lob grenade around corner at last known enemy position
      if (chasingLastKnown && dist > 10 && dist < 24 && now - bot.lastGrenadeAt > 12500 && Math.random() < 0.035) {
        bot.lastGrenadeAt = now;
        const gTypes: GrenadeId[] = ['frag', 'flash', 'incendiary', 'cluster'];
        const gType = gTypes[Math.floor(Math.random() * gTypes.length)];
        const def = GRENADES[gType];
        room.grenades.push({
          id: uid('g'),
          type: gType,
          ownerId: bot.id,
          team: bot.team,
          x: bot.x,
          y: bot.y + 1.45,
          z: bot.z,
          vx: wishMoveX * 14.0,
          vy: 5.0,
          vz: wishMoveZ * 14.0,
          detonated: false,
          detonateAt: now + def.fuseMs,
          expireAt: now + def.fuseMs + def.durationMs,
        });
      }
    }

    // Apply slide velocity override vs regular movement
    if ((bot.botSlideTimer || 0) > 0) {
      bot.botSlideTimer = Math.max(0, (bot.botSlideTimer || 0) - dt);
      bot.sliding = bot.botSlideTimer > 0;
      const frac = bot.botSlideTimer / 0.58;
      const slideSpd = 6.2 + frac * 7.8;
      wishMoveX = bot.botSlideDirX ?? wishMoveX;
      wishMoveZ = bot.botSlideDirZ ?? wishMoveZ;
      moveSpeed = slideSpd;
    } else {
      bot.sliding = false;
    }

    const colHeight = bot.sliding ? 0.95 : bot.crouching ? 1.15 : 1.7;
    const mx = wishMoveX * moveSpeed * dt;
    const mz = wishMoveZ * moveSpeed * dt;
    let movedX = false;
    let movedZ = false;

    if (!collidesWithBlocks(bot.x + mx, bot.y, bot.z, 0.45, colHeight, room.mapId, intactBarrels)) {
      bot.x += mx;
      movedX = true;
    }
    if (!collidesWithBlocks(bot.x, bot.y, bot.z + mz, 0.45, colHeight, room.mapId, intactBarrels)) {
      bot.z += mz;
      movedZ = true;
    }

    // Vertical gravity & obstacle-vaulting jumps
    if (!movedX && !movedZ) {
      if (bot.botGrounded && (bot.botJumpCooldown || 0) <= 0) {
        bot.botVy = 7.8;
        bot.botGrounded = false;
        bot.botJumpCooldown = 1.1;
      } else if (!closestEnemy) {
        bot.botTargetWp = map.waypoints[Math.floor(Math.random() * map.waypoints.length)];
        bot.botLastKnownEnemy = undefined;
      }
    }

    bot.botVy = (bot.botVy || 0) - 20 * dt;
    const nextY = bot.y + bot.botVy * dt;
    const supportY = getSupportHeightAt(bot.x, bot.z, bot.y, room.mapId);
    if (nextY <= supportY) {
      bot.y = supportY;
      bot.botVy = 0;
      bot.botGrounded = true;
    } else {
      bot.y = nextY;
      bot.botGrounded = false;
    }
  }
}

function stepGrenades(room: Room, dt: number, now: number) {
  const intactBarrels = getIntactBarrelSet(room);
  const remaining: GrenadeEntity[] = [];
  const spawnedChildren: GrenadeEntity[] = [];

  for (const g of room.grenades) {
    if (!g.detonated) {
      g.vy -= 18 * dt;
      const nx = g.x + g.vx * dt;
      const ny = g.y + g.vy * dt;
      const nz = g.z + g.vz * dt;
      const floorY = getSupportHeightAt(g.x, g.z, g.y, room.mapId) + 0.16;
      if (ny <= floorY) {
        g.y = floorY;
        g.vy = Math.abs(g.vy) * 0.44;
        g.vx *= 0.68;
        g.vz *= 0.68;
      } else {
        g.y = ny;
      }
      if (collidesWithBlocks(nx, g.y, g.z, 0.18, 0.25, room.mapId, intactBarrels)) {
        g.vx = -g.vx * 0.55;
      } else {
        g.x = nx;
      }
      if (collidesWithBlocks(g.x, g.y, nz, 0.18, 0.25, room.mapId, intactBarrels)) {
        g.vz = -g.vz * 0.55;
      } else {
        g.z = nz;
      }

      if (now >= g.detonateAt) {
        g.detonated = true;
        const def = GRENADES[g.type];
        g.expireAt = now + def.durationMs;
        const attacker = room.players.get(g.ownerId);

        if (g.type === 'frag' || g.type === 'incendiary' || g.type === 'plasma' || g.type === 'cluster') {
          for (const barrel of room.barrels.values()) {
            if (!barrel.intact) continue;
            const bd = Math.hypot(barrel.x - g.x, barrel.y + 0.6 - g.y, barrel.z - g.z);
            if (bd <= def.radius) {
              explodeBarrel(room, barrel.id, attacker);
            }
          }
        }

        if (g.type === 'frag' || g.type === 'cluster') {
          const baseDmg = g.isMini ? def.damage * 0.52 : def.damage;
          const blastRadius = g.isMini ? def.radius * 0.7 : def.radius;
          for (const p of room.players.values()) {
            if (!p.alive) continue;
            if (p.id !== g.ownerId && attacker && !isEnemy(room, attacker, p)) continue;
            const d = Math.hypot(p.x - g.x, p.y + 0.8 - g.y, p.z - g.z);
            if (d <= blastRadius) {
              const falloff = 1 - (d / blastRadius) * 0.72;
              applyDamage(room, attacker, p, baseDmg * falloff, def.shortName, false);
            }
          }
          if (g.type === 'cluster' && !g.isMini) {
            for (let c = 0; c < 3; c++) {
              const ang = (c / 3) * Math.PI * 2 + Math.random() * 0.5;
              spawnedChildren.push({
                id: uid('g'),
                type: 'frag',
                ownerId: g.ownerId,
                team: g.team,
                x: g.x,
                y: g.y + 0.3,
                z: g.z,
                vx: Math.cos(ang) * 6.2,
                vy: 5.5,
                vz: Math.sin(ang) * 6.2,
                detonated: false,
                detonateAt: now + 650,
                expireAt: now + 650 + GRENADES.frag.durationMs,
                isMini: true,
              });
            }
          }
        } else if (g.type === 'flash') {
          for (const p of room.players.values()) {
            if (!p.alive) continue;
            if (p.id !== g.ownerId && attacker && !isEnemy(room, attacker, p)) continue;
            const d = Math.hypot(p.x - g.x, p.y + 0.8 - g.y, p.z - g.z);
            if (d <= def.radius) {
              applyDamage(room, attacker, p, def.damage, def.shortName, false);
              if (!p.isBot) {
                const intensity = Math.max(0.35, 1 - d / def.radius);
                sendTo(p.ws, { type: 'player:flash', intensity, durationMs: 2200 });
              }
            }
          }
        } else if (g.type === 'plasma') {
          for (const p of room.players.values()) {
            if (!p.alive) continue;
            if (p.id !== g.ownerId && attacker && !isEnemy(room, attacker, p)) continue;
            const d = Math.hypot(p.x - g.x, p.y + 0.8 - g.y, p.z - g.z);
            if (d <= def.radius) {
              const falloff = 1 - (d / def.radius) * 0.55;
              applyDamage(room, attacker, p, def.damage * falloff, def.shortName, false);
              if (!p.isBot) {
                sendTo(p.ws, { type: 'player:slow', durationMs: 1200 });
              }
            }
          }
        }
      }
      remaining.push(g);
    } else {
      // Active effect zones (incendiary burn & plasma EMP slow/pulse)
      if (g.type === 'incendiary') {
        const def = GRENADES.incendiary;
        const attacker = room.players.get(g.ownerId);
        for (const p of room.players.values()) {
          if (!p.alive) continue;
          if (p.id !== g.ownerId && attacker && !isEnemy(room, attacker, p)) continue;
          const d = Math.hypot(p.x - g.x, p.z - g.z);
          if (d <= def.radius && Math.abs(p.y - g.y) < 2.2) {
            if (now - (p.botBurnTickAt || 0) >= 450) {
              p.botBurnTickAt = now;
              applyDamage(room, attacker, p, def.damage, def.shortName, false);
            }
          }
        }
      } else if (g.type === 'plasma') {
        const def = GRENADES.plasma;
        const attacker = room.players.get(g.ownerId);
        for (const p of room.players.values()) {
          if (!p.alive) continue;
          if (p.id !== g.ownerId && attacker && !isEnemy(room, attacker, p)) continue;
          const d = Math.hypot(p.x - g.x, p.z - g.z);
          if (d <= def.radius && Math.abs(p.y - g.y) < 2.6) {
            if (now - (p.botEmpTickAt || 0) >= 650) {
              p.botEmpTickAt = now;
              applyDamage(room, attacker, p, 8, def.shortName, false);
              if (!p.isBot) {
                sendTo(p.ws, { type: 'player:slow', durationMs: 900 });
              }
            }
          }
        }
      }
      if (now < g.expireAt) {
        remaining.push(g);
      }
    }
  }
  room.grenades = [...remaining, ...spawnedChildren];
}

// Main 20Hz simulation loop
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    let realCount = 0;
    for (const p of room.players.values()) {
      if (!p.isBot) realCount++;
    }
    const dt = Math.min(0.1, (now - room.lastTickAt) / 1000);
    room.lastTickAt = now;

    if (room.phase === 'playing') {
      if (realCount > 0) {
        room.timeRemainingSec = Math.max(0, room.timeRemainingSec - dt);
        if (room.timeRemainingSec <= 0) {
          endMatch(room);
        }

        // Respawn exploded barrels
        for (const barrel of room.barrels.values()) {
          if (!barrel.intact && now >= barrel.respawnAt) {
            barrel.intact = true;
            barrel.hp = barrel.maxHp;
          }
        }

        // Respawn dead players/bots
        for (const p of room.players.values()) {
          if (p.alive && p.burnUntil > now && now >= p.burnTickAt) {
            p.burnTickAt = now + 700;
            applyDamage(room, undefined, p, 8, 'Quemadura', false);
          }
          if (!p.alive && now >= p.respawnAt) {
            const sp = getSpawnPoint(room.mapId, p.team, Math.floor(Math.random() * 5));
            p.x = sp.x;
            p.y = sp.y;
            p.z = sp.z;
            p.hp = p.maxHp;
            p.alive = true;
            p.sliding = false;
            p.crouching = false;
            if (p.isBot) {
              p.botVy = 0;
              p.botGrounded = true;
              p.botSlideTimer = 0;
              p.botReloadUntil = 0;
              p.weaponId = p.botPrimaryWeapon || p.weaponId;
              p.botMagAmmo = WEAPONS[p.weaponId].magSize;
              p.botLastKnownEnemy = undefined;
              p.botLastDamagedAt = 0;
            } else {
              sendTo(p.ws, { type: 'player:respawn', spawn: sp, hp: p.maxHp });
            }
          }
        }

        stepBots(room, dt, now);
        stepGrenades(room, dt, now);
      }
    } else if (room.phase === 'voting') {
      if (now >= room.voteEndsAt) {
        startNextMap(room);
      }
    }

    if (realCount > 0 && now - room.lastBroadcastAt >= 50) {
      room.lastBroadcastAt = now;
      broadcastRoom(room, { type: 'room:state', state: toRoomStatePayload(room) });
    }
  }
}, 50);

async function startServer() {
  const app = express();
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    lobbyClients.add(ws);
    sendTo(ws, { type: 'lobby:rooms', rooms: getRoomSummaries() });
    sendTo(ws, { type: 'lobby:leaderboard', entries: getLeaderboard() });

    const leaveCurrentRoom = () => {
      const ref = clientRoomMap.get(ws);
      if (!ref) return;
      clientRoomMap.delete(ws);
      const room = rooms.get(ref.roomId);
      if (!room) {
        broadcastLobbyRooms();
        return;
      }
      const departing = room.players.get(ref.playerId);
      room.players.delete(ref.playerId);
      if (room.ownerPlayerId === ref.playerId) {
        room.ownerPlayerId = Array.from(room.players.values()).find((p) => !p.isBot)?.id;
      }
      reconcileBots(room);

      if (departing) {
        broadcastRoom(room, {
          type: 'chat:message',
          msg: {
            id: uid('sys'),
            senderName: 'Sistema',
            senderTeam: 'SYSTEM',
            channel: 'room',
            text: `${departing.name} salió de la partida.`,
            timestamp: Date.now(),
          },
        });
      }

      // Keep seeded rooms or rooms with players; prune empty custom rooms beyond the initial 3
      let realCount = 0;
      for (const p of room.players.values()) if (!p.isBot) realCount++;
      if (realCount === 0 && rooms.size > 3) {
        rooms.delete(room.id);
      }
      broadcastLobbyRooms();
    };

    const joinRoom = (
      room: Room,
      nickname: string,
      weaponId: WeaponId,
      skinId: SkinId,
      password?: string,
      appearance?: OperatorAppearance,
      damageUpgradeLevel = 0
    ) => {
      if (room.password && room.password !== (password || '').trim()) {
        sendTo(ws, { type: 'room:error', message: 'Contraseña incorrecta para esta sala.' });
        return;
      }

      leaveCurrentRoom();

      // Count real players per team to assign balanced team
      let realA = 0;
      let realB = 0;
      for (const p of room.players.values()) {
        if (!p.isBot) {
          if (p.team === 'A') realA++;
          else realB++;
        }
      }
      const maxPlayers = MODE_MAX_PLAYERS[room.mode];
      const realPlayers = realA + realB;
      const maxPerTeam = maxPlayers / 2;
      if (
        room.mode === 'ffa'
          ? realPlayers >= maxPlayers
          : realA >= maxPerTeam && realB >= maxPerTeam
      ) {
        sendTo(ws, { type: 'room:error', message: 'La sala está llena de jugadores reales.' });
        return;
      }

      const team: Team =
        room.mode === 'ffa' ? (realPlayers % 2 === 0 ? 'A' : 'B') : realA <= realB ? 'A' : 'B';
      const playerId = uid('p');
      const sp = getSpawnPoint(room.mapId, team, realA + realB);

      const player: ServerPlayer = {
        id: playerId,
        name: nickname.trim().slice(0, 18) || `Soldado-${Math.floor(Math.random() * 900 + 100)}`,
        team,
        isBot: false,
        ws,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        yaw: team === 'A' ? -Math.PI / 2 : Math.PI / 2,
        pitch: 0,
        crouching: false,
        sliding: false,
        sprinting: false,
        ads: false,
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnAt: 0,
        spawnProtectionUntil: Date.now() + 15000,
        weaponId,
        damageUpgradeLevel: Math.max(0, Math.min(3, Math.floor(damageUpgradeLevel))),
        skinId,
        appearance: appearance ?? randomBotAppearance(team),
        kills: 0,
        deaths: 0,
        lastShotAt: 0,
        lastGrenadeAt: 0,
        speaking: false,
        burnUntil: 0,
        burnTickAt: 0,
      };

      room.players.set(playerId, player);
      room.ownerPlayerId = room.ownerPlayerId || playerId;
      reconcileBots(room); // Bot yields slot automatically!
      clientRoomMap.set(ws, { roomId: room.id, playerId });

      sendTo(ws, {
        type: 'room:joined',
        playerId,
        team,
        state: toRoomStatePayload(room),
      });

      broadcastLobbyRooms();

      broadcastRoom(
        room,
        {
          type: 'chat:message',
          msg: {
            id: uid('sys'),
            senderName: 'Sistema',
            senderTeam: 'SYSTEM',
            channel: 'room',
            text: `${player.name} se unió al Equipo ${team === 'A' ? 'Alpha' : 'Omega'}.`,
            timestamp: Date.now(),
          },
        },
        playerId
      );
    };

    ws.on('message', (rawData) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(rawData)) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendTo(ws, { type: 'pong', t: msg.t });
        return;
      }

      if (msg.type === 'lobby:list') {
        sendTo(ws, { type: 'lobby:rooms', rooms: getRoomSummaries() });
        sendTo(ws, { type: 'lobby:leaderboard', entries: getLeaderboard() });
        return;
      }

      if (msg.type === 'room:create') {
        if (!MODE_MAX_PLAYERS[msg.mode] || !MAP_LIST.some((map) => map.id === msg.mapId)) {
          sendTo(ws, { type: 'room:error', message: 'El modo o mapa seleccionado no es válido.' });
          return;
        }
        const room = createRoom({
          name: msg.name,
          mode: msg.mode,
          mapId: msg.mapId,
          password: msg.password,
          scoreLimit: msg.scoreLimit,
          timeLimitMin: msg.timeLimitMin,
          waiting: true,
        });
        joinRoom(room, msg.nickname, msg.weaponId, msg.skinId, msg.password, msg.appearance, msg.damageUpgradeLevel);
        return;
      }

      if (msg.type === 'room:join') {
        const room = rooms.get(msg.roomId);
        if (!room) {
          sendTo(ws, { type: 'room:error', message: 'La sala ya no existe.' });
          return;
        }
        joinRoom(room, msg.nickname, msg.weaponId, msg.skinId, msg.password, msg.appearance, msg.damageUpgradeLevel);
        return;
      }

      if (msg.type === 'room:quick_join') {
        let bestRoom: Room | undefined;
        for (const r of rooms.values()) {
          if (r.password) continue;
          let reals = 0;
          for (const p of r.players.values()) if (!p.isBot) reals++;
          if (reals < MODE_MAX_PLAYERS[r.mode]) {
            bestRoom = r;
            break;
          }
        }
        if (!bestRoom) {
          bestRoom = createRoom({
            name: 'Partida Rápida',
            mode: '4v4',
            mapId: MAP_LIST[Math.floor(Math.random() * MAP_LIST.length)].id,
            allowBots: true,
          });
        }
        joinRoom(bestRoom, msg.nickname, msg.weaponId, msg.skinId, undefined, msg.appearance, msg.damageUpgradeLevel);
        return;
      }

      if (msg.type === 'room:leave') {
        leaveCurrentRoom();
        sendTo(ws, { type: 'lobby:rooms', rooms: getRoomSummaries() });
        return;
      }

      const ref = clientRoomMap.get(ws);
      if (!ref) return;
      const room = rooms.get(ref.roomId);
      const player = room?.players.get(ref.playerId);
      if (!room || !player) return;

      if (msg.type === 'room:start') {
        if (room.phase !== 'waiting' || room.ownerPlayerId !== player.id) return;
        room.phase = 'playing';
        room.timeRemainingSec = room.timeLimitSec;
        room.lastTickAt = Date.now();
          for (const participant of room.players.values()) {
            participant.spawnProtectionUntil = participant.isBot ? 0 : Date.now() + 15000;
          }
        reconcileBots(room);
        broadcastRoom(room, { type: 'room:state', state: toRoomStatePayload(room) });
        broadcastLobbyRooms();
        return;
      }

      if (msg.type === 'team:change') {
        if (room.mode === 'ffa' || room.phase !== 'waiting') return;
        const nextTeam: Team = player.team === 'A' ? 'B' : 'A';
        const teamCount = Array.from(room.players.values()).filter(
          (p) => !p.isBot && p.team === nextTeam
        ).length;
        if (teamCount >= MODE_MAX_PLAYERS[room.mode] / 2) {
          sendTo(player.ws, {
            type: 'chat:message',
            msg: {
              id: uid('sys'),
              senderName: 'Sistema',
              senderTeam: 'SYSTEM',
              channel: 'room',
              text: 'Ese equipo ya está completo.',
              timestamp: Date.now(),
            },
          });
          return;
        }
        player.team = nextTeam;
        const spawn = getSpawnPoint(room.mapId, nextTeam);
        player.x = spawn.x;
        player.y = spawn.y;
        player.z = spawn.z;
        player.hp = player.maxHp;
        player.alive = true;
        player.spawnProtectionUntil = Date.now() + 15000;
        if (room.allowBots) reconcileBots(room);
        broadcastRoom(room, { type: 'room:state', state: toRoomStatePayload(room) });
        return;
      }

      if (msg.type === 'player:state') {
        if (!player.alive) return;
        if (
          !Number.isFinite(msg.x) ||
          !Number.isFinite(msg.y) ||
          !Number.isFinite(msg.z) ||
          !Number.isFinite(msg.yaw) ||
          !Number.isFinite(msg.pitch)
        ) {
          return;
        }
        const map = getMapDef(room.mapId);
        player.x = Math.max(-map.bounds.halfX + 0.5, Math.min(map.bounds.halfX - 0.5, msg.x));
        player.y = Math.max(0, Math.min(18, msg.y));
        player.z = Math.max(-map.bounds.halfZ + 0.5, Math.min(map.bounds.halfZ - 0.5, msg.z));
        player.yaw = msg.yaw;
        player.pitch = msg.pitch;
        player.crouching = Boolean(msg.crouching);
        player.sliding = Boolean(msg.sliding);
        player.sprinting = Boolean(msg.sprinting);
        player.ads = Boolean(msg.ads);
        if (WEAPONS[msg.weaponId]) player.weaponId = msg.weaponId;
        player.skinId = msg.skinId;
        return;
      }

      if (msg.type === 'player:loadout') {
        if (WEAPONS[msg.weaponId]) player.weaponId = msg.weaponId;
        player.skinId = msg.skinId;
        if (Number.isInteger(msg.damageUpgradeLevel)) {
          player.damageUpgradeLevel = Math.max(0, Math.min(3, msg.damageUpgradeLevel!));
        }
        if (msg.appearance) {
          player.appearance = msg.appearance;
        }
        return;
      }

      if (msg.type === 'loot:open') {
        if (!room.lootChest || room.lootChest.opened || room.phase !== 'playing') return;
        const distance = Math.hypot(player.x - room.lootChest.x, player.z - room.lootChest.z);
        if (distance > 3.2 || !player.alive) return;

        room.lootChest.opened = true;
        const obtained = Math.random() < 0.05;
        if (obtained) {
          player.weaponId = 'eclipse_x';
          player.damageUpgradeLevel = 0;
        }
        sendTo(player.ws, {
          type: 'loot:result',
          obtained,
          weaponId: obtained ? 'eclipse_x' : undefined,
        });
        broadcastRoom(room, { type: 'room:state', state: toRoomStatePayload(room) });
        return;
      }

      if (msg.type === 'player:shoot') {
        if (!player.alive || room.phase !== 'playing' || Date.now() < player.spawnProtectionUntil) return;
        const weapon = WEAPONS[msg.weaponId];
        if (!weapon) return;
        if (
          !msg.origin ||
          !msg.dir ||
          !Number.isFinite(msg.origin.x) ||
          !Number.isFinite(msg.origin.y) ||
          !Number.isFinite(msg.origin.z) ||
          !Number.isFinite(msg.dir.x) ||
          !Number.isFinite(msg.dir.y) ||
          !Number.isFinite(msg.dir.z)
        ) {
          return;
        }
        const now = Date.now();
        if (now - player.lastShotAt < weapon.fireRateMs * 0.72) return;
        player.lastShotAt = now;

        const len = Math.hypot(msg.dir.x, msg.dir.y, msg.dir.z) || 1;
        const dx = msg.dir.x / len;
        const dy = msg.dir.y / len;
        const dz = msg.dir.z / len;
        const intactBarrels = getIntactBarrelSet(room);
        const wallDist = rayMapDistance(
          msg.origin.x,
          msg.origin.y,
          msg.origin.z,
          dx,
          dy,
          dz,
          weapon.range,
          room.mapId,
          intactBarrels
        );

        let hitVictim: ServerPlayer | undefined;
        let hitDist = wallDist;
        let isHeadshot = Boolean(msg.headshot);

        if (msg.hitTargetId) {
          const candidate = room.players.get(msg.hitTargetId);
          if (candidate && candidate.alive && isEnemy(room, player, candidate)) {
            const distToTarget = Math.hypot(
              candidate.x - msg.origin.x,
              candidate.y + 1.1 - msg.origin.y,
              candidate.z - msg.origin.z
            );
            const maxAllowed = msg.thrownMelee
              ? 18
              : weapon.isMelee
                ? 3.6
                : Math.min(wallDist + 0.9, weapon.range + 2);
            if (distToTarget <= maxAllowed) {
              hitVictim = candidate;
              hitDist = distToTarget;
            }
          }
        }

        if (hitVictim) {
          const baseDmg = weapon.isMelee
            ? msg.thrownMelee
              ? 82
              : msg.heavyMelee
                ? 95
                : 55
            : weapon.id === 'shotgun'
              ? weapon.damage * 4.5
              : weapon.id === 'auto_shotgun'
                ? weapon.damage * 3.8
                : weapon.damage;
          const upgradedDamage = baseDmg + (weapon.isMelee ? 0 : player.damageUpgradeLevel * 5);
          const finalDmg = weapon.oneShot
            ? hitVictim.maxHp
            : isHeadshot
              ? upgradedDamage * weapon.headshotMult
              : upgradedDamage;
          applyDamage(room, player, hitVictim, finalDmg, weapon.shortName, isHeadshot);
        } else if (msg.hitBarrelId) {
          const barrel = room.barrels.get(msg.hitBarrelId);
          if (barrel && barrel.intact) {
            const barrelDist = Math.hypot(
              barrel.x - msg.origin.x,
              barrel.y + 0.6 - msg.origin.y,
              barrel.z - msg.origin.z
            );
            if (barrelDist <= (weapon.isMelee ? 3.6 : weapon.range + 2)) {
              const barrelDmg =
                weapon.damage *
                (weapon.id === 'shotgun' || weapon.id === 'auto_shotgun' ? 2.5 : 1);
              barrel.hp -= barrelDmg;
              if (barrel.hp <= 0) {
                explodeBarrel(room, barrel.id, player);
              } else {
                broadcastRoom(room, {
                  type: 'barrel:hit',
                  barrelId: barrel.id,
                  x: barrel.x,
                  y: barrel.y,
                  z: barrel.z,
                  hpPct: Math.max(0, barrel.hp / barrel.maxHp),
                });
              }
            }
          }
        }

        const endPoint = msg.hitPoint ?? {
          x: msg.origin.x + dx * hitDist,
          y: msg.origin.y + dy * hitDist,
          z: msg.origin.z + dz * hitDist,
        };

        broadcastRoom(
          room,
          {
            type: 'player:shot_fx',
            shooterId: player.id,
            weaponId: msg.weaponId,
            origin: msg.origin,
            endPoint,
            hitPlayerId: hitVictim?.id,
            headshot: isHeadshot,
          },
          player.id
        );
        return;
      }

      if (msg.type === 'player:grenade') {
        if (!player.alive || room.phase !== 'playing' || Date.now() < player.spawnProtectionUntil) return;
        const def = GRENADES[msg.grenadeId];
        if (
          !def ||
          !msg.origin ||
          !msg.velocity ||
          !Number.isFinite(msg.origin.x) ||
          !Number.isFinite(msg.origin.y) ||
          !Number.isFinite(msg.origin.z) ||
          !Number.isFinite(msg.velocity.x) ||
          !Number.isFinite(msg.velocity.y) ||
          !Number.isFinite(msg.velocity.z)
        ) {
          return;
        }
        const now = Date.now();
        if (now - player.lastGrenadeAt < 4500) return;
        player.lastGrenadeAt = now;
        room.grenades.push({
          id: uid('g'),
          type: msg.grenadeId,
          ownerId: player.id,
          team: player.team,
          x: msg.origin.x,
          y: msg.origin.y,
          z: msg.origin.z,
          vx: msg.velocity.x,
          vy: msg.velocity.y,
          vz: msg.velocity.z,
          detonated: false,
          detonateAt: now + def.fuseMs,
          expireAt: now + def.fuseMs + def.durationMs,
        });
        return;
      }

      if (msg.type === 'match:vote') {
        if (room.phase !== 'voting') return;
        if (room.voteOptions.some((o) => o.mapId === msg.mapId)) {
          room.votes.set(player.id, msg.mapId);
        }
        return;
      }

      if (msg.type === 'chat:send') {
        const clean = msg.text.trim().slice(0, 140);
        if (!clean || (msg.channel !== 'global' && msg.channel !== 'room')) return;
        const chatMsg = {
          id: uid('c'),
          senderName: player.name,
          senderTeam: player.team,
          channel: msg.channel,
          text: clean,
          timestamp: Date.now(),
        };
        if (msg.channel === 'room') {
          broadcastRoom(room, { type: 'chat:message', msg: chatMsg });
        } else {
          const raw = JSON.stringify({ type: 'chat:message', msg: chatMsg } satisfies ServerMessage);
          for (const client of lobbyClients) {
            if (client.readyState === WebSocket.OPEN) client.send(raw);
          }
        }
        return;
      }

      if (msg.type === 'rtc:signal') {
        const target = room.players.get(msg.targetId);
        if (target && !target.isBot) {
          sendTo(target.ws, {
            type: 'rtc:signal',
            fromId: player.id,
            signalType: msg.signalType,
            data: msg.data,
          });
        }
        return;
      }

      if (msg.type === 'rtc:speaking') {
        player.speaking = msg.speaking;
        broadcastRoom(room, { type: 'rtc:speaking', playerId: player.id, speaking: msg.speaking }, player.id);
      }
    });

    ws.on('close', () => {
      lobbyClients.delete(ws);
      leaveCurrentRoom();
    });
  });

  // Dev Vite middleware vs Production static serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`WEB STRIKE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
