import { randomUUID } from 'node:crypto';
import type { Server } from 'socket.io';
import {
  PLAYER_COLORS,
  pathLength,
  validateRoute,
  defaultMatchStartAt,
  type GameMap,
  type Point,
  type PlayerPublic,
  type RoomPhase,
  type RoomState,
} from '@catcatcat/shared';
import { config } from '../config.js';
import { getMap } from '../maps/repo.js';
import { GameSimulator } from '../game/simulator.js';
import { persistFinishedMatch } from '../users/matchRepo.js';
import type { LeaderboardEntry } from '@catcatcat/shared';
import type { PlayerJoinMeta } from './player-meta.js';

/** 猫爪确认限时（秒） */
const PREP_TIMEOUT_SEC = 20;
/** DEBUG: 卡在击掌界面，超时/全员就绪都不进游戏 —— 查完改回 false */
const DEBUG_HOLD_PREP = false;
/** 未确认准备的匹配惩罚（秒） */
const QUEUE_PENALTY_SEC = 30;
/** 加载页最长等待，超时后未完成的也开跑 */
const LOAD_TIMEOUT_SEC = 25;
const FALLBACK_AVATAR = 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png';

type Player = {
  id: string;
  socketId: string;
  nickname: string;
  color: string;
  spawnId: string | null;
  prepReady: boolean;
  ready: boolean;
  route: Point[] | null;
  rankSeed: number;
  userId: string | null;
  avatarUrl: string;
  heroId: string | null;
  heroName: string;
  title: string;
  loadProgress: number;
};

type Room = {
  roomId: string;
  mapId: string;
  map: GameMap;
  phase: RoomPhase;
  players: Map<string, Player>;
  sim: GameSimulator | null;
  tickTimer: NodeJS.Timeout | null;
  matchTimer: NodeJS.Timeout | null;
  matchTickTimer: NodeJS.Timeout | null;
  countdownTimer: NodeJS.Timeout | null;
  prepTimer: NodeJS.Timeout | null;
  prepTickTimer: NodeJS.Timeout | null;
  loadTimer: NodeJS.Timeout | null;
  matchStartedAt: number;
  prepStartedAt: number;
  countdownSec: number;
  lastSnapshot: ReturnType<GameSimulator['tick']> | null;
};

export class RoomManager {
  private rooms = new Map<string, Room>();
  private socketToPlayer = new Map<string, { roomId: string; playerId: string }>();
  /** nickname(lower) → penalty until ms */
  private penalties = new Map<string, number>();

  constructor(private io: Server) {}

  private matchStartAt(map: GameMap): number {
    if (config.matchStartAtOverride > 0) return config.matchStartAtOverride;
    const configured = map.config.matchStartAt;
    if (configured && configured > 0) return configured;
    return defaultMatchStartAt(map.maxPlayers);
  }

  private assertNoPenalty(nickname: string): void {
    const key = nickname.toLowerCase();
    const until = this.penalties.get(key);
    if (!until) return;
    const left = Math.ceil((until - Date.now()) / 1000);
    if (left <= 0) {
      this.penalties.delete(key);
      return;
    }
    throw new Error(`未确认准备，匹配惩罚中，还需等待 ${left} 秒`);
  }

  private applyPenalty(nickname: string): void {
    this.penalties.set(nickname.toLowerCase(), Date.now() + QUEUE_PENALTY_SEC * 1000);
  }

  /** Open matchmaking/prep room with free seats for this map. */
  private findJoinableRoom(mapId: string): Room | null {
    for (const room of this.rooms.values()) {
      if (room.mapId !== mapId) continue;
      if (room.phase !== 'matchmaking' && room.phase !== 'prep') continue;
      if (room.players.size >= room.map.maxPlayers) continue;
      return room;
    }
    return null;
  }

  private createRoom(mapId: string, map: GameMap): Room {
    const room: Room = {
      roomId: `public:${mapId}:${randomUUID().slice(0, 8)}`,
      mapId,
      map,
      phase: 'matchmaking',
      players: new Map(),
      sim: null,
      tickTimer: null,
      matchTimer: null,
      matchTickTimer: null,
      countdownTimer: null,
      prepTimer: null,
      prepTickTimer: null,
      loadTimer: null,
      matchStartedAt: Date.now(),
      prepStartedAt: 0,
      countdownSec: 0,
      lastSnapshot: null,
    };
    this.rooms.set(room.roomId, room);
    this.armMatchTimeout(room);
    this.armMatchTick(room);
    return room;
  }

  async joinRoom(
    socketId: string,
    mapId: string,
    nickname: string,
    meta?: PlayerJoinMeta,
  ): Promise<RoomState> {
    const nick = nickname.trim().slice(0, 16);
    if (!nick) throw new Error('请输入昵称');

    const map = await getMap(mapId);
    if (!map) throw new Error('地图不存在');

    // Already in a room for this map (e.g. Match → Room same socket) — just resync
    const existing = this.socketToPlayer.get(socketId);
    if (existing) {
      const room = this.rooms.get(existing.roomId);
      const player = room?.players.get(existing.playerId);
      if (room && player && room.mapId === mapId && player.nickname === nick) {
        if (meta) {
          player.userId = meta.userId;
          player.avatarUrl = meta.avatarUrl;
          if (room.phase === 'matchmaking' || room.phase === 'prep') {
            player.heroId = meta.heroId;
            player.heroName = meta.heroName;
          }
          player.title = meta.title;
        }
        return this.buildState(room, player.id);
      }
    }

    this.assertNoPenalty(nick);
    this.leaveBySocket(socketId);

    let room = this.findJoinableRoom(mapId);
    if (!room) {
      room = this.createRoom(mapId, map);
    } else {
      room.map = map;
    }

    if (room.players.size >= room.map.maxPlayers) {
      throw new Error('房间已满');
    }

    for (const p of room.players.values()) {
      if (p.nickname === nick) throw new Error('昵称已被占用');
    }

    const color = PLAYER_COLORS[room.players.size % PLAYER_COLORS.length]!;
    const player: Player = {
      id: randomUUID(),
      socketId,
      nickname: nick,
      color,
      spawnId: null,
      prepReady: false,
      ready: false,
      route: null,
      rankSeed: Math.random(),
      userId: meta?.userId ?? null,
      avatarUrl: meta?.avatarUrl || FALLBACK_AVATAR,
      heroId: meta?.heroId ?? null,
      heroName: meta?.heroName || '猫猫选手',
      title: meta?.title || '猫猫选手',
      loadProgress: 0,
    };
    room.players.set(player.id, player);
    this.socketToPlayer.set(socketId, { roomId: room.roomId, playerId: player.id });

    if (room.phase === 'matchmaking') {
      this.maybeLeaveMatchmaking(room);
    }
    this.broadcast(room);
    return this.buildState(room, player.id);
  }

  /** Notify others still on the finished screen; caller should leave & re-queue. */
  inviteRematch(socketId: string): { mapId: string; mapName: string } {
    const { room, player } = this.requirePhase(socketId, ['finished']);
    this.io.to(room.roomId).emit('rematch_invite', {
      fromPlayerId: player.id,
      fromNickname: player.nickname,
      mapId: room.mapId,
      mapName: room.map.name,
    });
    return { mapId: room.mapId, mapName: room.map.name };
  }

  leaveBySocket(socketId: string): void {
    const ref = this.socketToPlayer.get(socketId);
    if (!ref) return;
    const room = this.rooms.get(ref.roomId);
    this.socketToPlayer.delete(socketId);
    if (!room) return;

    room.players.delete(ref.playerId);
    if (room.players.size === 0) {
      this.destroyRoom(room);
      return;
    }

    if (room.phase === 'prep') {
      this.maybeFinishPrep(room);
    } else if (room.phase === 'drafting' || room.phase === 'ready_check') {
      this.maybeStartRace(room);
    } else if (room.phase === 'loading') {
      this.maybeFinishLoading(room);
    } else if (room.phase === 'matchmaking') {
      this.maybeLeaveMatchmaking(room);
    }
    this.broadcast(room);
  }

  setPrepReady(socketId: string, ready: boolean): RoomState {
    const { room, player } = this.requirePhase(socketId, ['prep']);
    player.prepReady = ready;
    this.broadcast(room);
    this.maybeFinishPrep(room);
    return this.buildState(room, player.id);
  }

  selectSpawn(socketId: string, spawnId: string): RoomState {
    const { room, player } = this.requirePhase(socketId, ['spawn_race']);
    if (player.spawnId) throw new Error('你已经抢到起点了');

    const spawn = room.map.elements.spawns.find((s) => s.id === spawnId);
    if (!spawn) throw new Error('起点不存在');

    for (const p of room.players.values()) {
      if (p.spawnId === spawnId) throw new Error('手慢了，被抢走啦');
    }

    player.spawnId = spawnId;
    player.ready = false;
    player.route = null;
    this.broadcast(room);
    this.maybeEnterDrafting(room);
    return this.buildState(room, player.id);
  }

  updateRoute(socketId: string, points: Point[]): RoomState {
    const { room, player } = this.requirePhase(socketId, ['drafting', 'ready_check']);
    if (!player.spawnId) throw new Error('请先抢到起点');

    if (!points || points.length < 2) {
      player.route = null;
      player.ready = false;
      room.phase = 'drafting';
      this.broadcast(room);
      return this.buildState(room, player.id);
    }

    const spawn = room.map.elements.spawns.find((s) => s.id === player.spawnId);
    if (!spawn) throw new Error('起点无效');

    const maxLength = room.map.config.initialFish * room.map.config.pxPerFish;
    const result = validateRoute({
      points,
      spawn,
      finish: room.map.elements.finish,
      supplies: room.map.elements.supplies,
      maxLength,
      supplyRadius: room.map.config.supplyRadius,
      finishRadius: room.map.config.finishRadius,
      spawnSnap: 40,
      decors: room.map.elements.decors,
    });
    if (!result.ok) throw new Error(result.error);

    player.route = result.points;
    player.ready = false;
    room.phase = 'drafting';
    this.broadcast(room);
    return this.buildState(room, player.id);
  }

  setReady(socketId: string, ready: boolean): RoomState {
    const { room, player } = this.requirePhase(socketId, ['drafting', 'ready_check']);
    if (ready) {
      if (!player.spawnId) throw new Error('请先抢到起点');
      if (!player.route || player.route.length < 2) throw new Error('请先画完路线');
    }
    player.ready = ready;
    this.broadcast(room);
    this.maybeStartRace(room);
    return this.buildState(room, player.id);
  }

  setLoadProgress(socketId: string, progress: number): RoomState {
    const { room, player } = this.requirePhase(socketId, ['loading']);
    const next = Math.max(0, Math.min(100, Math.round(progress)));
    if (next <= player.loadProgress) return this.buildState(room, player.id);
    player.loadProgress = next;
    this.broadcast(room);
    this.maybeFinishLoading(room);
    return this.buildState(room, player.id);
  }

  private requirePhase(
    socketId: string,
    phases: RoomPhase[]
  ): { room: Room; player: Player } {
    const ref = this.socketToPlayer.get(socketId);
    if (!ref) throw new Error('尚未加入房间');
    const room = this.rooms.get(ref.roomId);
    if (!room) throw new Error('房间不存在');
    if (!phases.includes(room.phase)) {
      throw new Error('当前阶段不能这样做');
    }
    const player = room.players.get(ref.playerId);
    if (!player) throw new Error('玩家不存在');
    return { room, player };
  }

  private armMatchTimeout(room: Room): void {
    if (room.matchTimer) clearTimeout(room.matchTimer);
    const timeoutSec = room.map.config.matchTimeoutSec || 60;
    room.matchTimer = setTimeout(() => {
      if (room.phase !== 'matchmaking') return;
      if (room.players.size >= 1) {
        this.enterPrep(room);
      }
    }, timeoutSec * 1000);
  }

  private armMatchTick(room: Room): void {
    if (room.matchTickTimer) clearInterval(room.matchTickTimer);
    room.matchTickTimer = setInterval(() => {
      if (room.phase !== 'matchmaking') {
        if (room.matchTickTimer) clearInterval(room.matchTickTimer);
        room.matchTickTimer = null;
        return;
      }
      this.broadcast(room);
    }, 1000);
  }

  private clearPrepTimers(room: Room): void {
    if (room.prepTimer) clearTimeout(room.prepTimer);
    if (room.prepTickTimer) clearInterval(room.prepTickTimer);
    room.prepTimer = null;
    room.prepTickTimer = null;
  }

  private armPrepTimers(room: Room): void {
    this.clearPrepTimers(room);
    room.prepStartedAt = Date.now();
    room.prepTimer = setTimeout(() => this.handlePrepTimeout(room), PREP_TIMEOUT_SEC * 1000);
    room.prepTickTimer = setInterval(() => {
      if (room.phase !== 'prep') {
        this.clearPrepTimers(room);
        return;
      }
      this.broadcast(room);
    }, 1000);
  }

  private handlePrepTimeout(room: Room): void {
    if (room.phase !== 'prep') return;
    this.clearPrepTimers(room);

    if (DEBUG_HOLD_PREP) {
      console.log('[DEBUG_HOLD_PREP] prep timeout ignored — staying on high-five');
      this.broadcast(room);
      return;
    }

    // 开发阶段默认不踢：未击掌也可继续开局；上线设 PREP_KICK_DODGERS=1
    if (!config.prepKickDodgers) {
      this.startScout(room);
      return;
    }

    const dodgers = [...room.players.values()].filter((p) => !p.prepReady);
    for (const p of dodgers) {
      this.applyPenalty(p.nickname);
      this.socketToPlayer.delete(p.socketId);
      room.players.delete(p.id);
      this.io.to(p.socketId).emit('kicked', {
        reason: `未在确认阶段点击准备，匹配惩罚 ${QUEUE_PENALTY_SEC} 秒`,
        penaltySec: QUEUE_PENALTY_SEC,
      });
    }

    if (room.players.size === 0) {
      this.destroyRoom(room);
      return;
    }

    // 已确认的猫猫回到匹配，继续等人
    this.resetRoom(room);
    this.armMatchTimeout(room);
    this.armMatchTick(room);
    this.broadcast(room);
    for (const p of room.players.values()) {
      this.io.to(p.socketId).emit('error_message', {
        message: '有猫猫未确认准备，本局取消，重新匹配中…',
      });
    }
  }

  private maybeLeaveMatchmaking(room: Room): void {
    if (room.phase !== 'matchmaking') return;
    const need = this.matchStartAt(room.map);
    if (room.players.size >= need) {
      this.enterPrep(room);
    }
  }

  private enterPrep(room: Room): void {
    if (room.matchTimer) {
      clearTimeout(room.matchTimer);
      room.matchTimer = null;
    }
    if (room.matchTickTimer) {
      clearInterval(room.matchTickTimer);
      room.matchTickTimer = null;
    }
    room.phase = 'prep';
    for (const p of room.players.values()) {
      p.prepReady = false;
      p.ready = false;
      p.spawnId = null;
      p.route = null;
      p.rankSeed = Math.random();
    }
    this.armPrepTimers(room);
    this.broadcast(room);
  }

  private maybeFinishPrep(room: Room): void {
    if (room.phase !== 'prep') return;
    if (room.players.size < 1) return;
    const all = [...room.players.values()].every((p) => p.prepReady);
    if (!all) return;
    if (DEBUG_HOLD_PREP) {
      console.log('[DEBUG_HOLD_PREP] all ready ignored — staying on high-five');
      return;
    }
    this.clearPrepTimers(room);
    this.startScout(room);
  }

  /** Free look-around before 3-2-1; no overlay — just a timer hint on client. */
  private startScout(room: Room): void {
    const sec = Math.max(0, Math.floor(room.map.config.scoutSec ?? 0));
    if (sec <= 0) {
      this.startCountdown(room);
      return;
    }
    room.phase = 'scout';
    room.countdownSec = sec;
    this.broadcast(room);

    if (room.countdownTimer) clearInterval(room.countdownTimer);
    room.countdownTimer = setInterval(() => {
      room.countdownSec -= 1;
      if (room.countdownSec <= 0) {
        if (room.countdownTimer) clearInterval(room.countdownTimer);
        room.countdownTimer = null;
        this.startCountdown(room);
        return;
      }
      this.broadcast(room);
    }, 1000);
  }

  private startCountdown(room: Room): void {
    room.phase = 'countdown';
    room.countdownSec = 3;
    this.broadcast(room);

    if (room.countdownTimer) clearInterval(room.countdownTimer);
    room.countdownTimer = setInterval(() => {
      room.countdownSec -= 1;
      if (room.countdownSec <= 0) {
        if (room.countdownTimer) clearInterval(room.countdownTimer);
        room.countdownTimer = null;
        room.phase = 'spawn_race';
        room.countdownSec = 0;
        this.broadcast(room);
        return;
      }
      this.broadcast(room);
    }, 1000);
  }

  private maybeEnterDrafting(room: Room): void {
    if (room.phase !== 'spawn_race') return;
    const allHave = [...room.players.values()].every((p) => p.spawnId);
    if (!allHave) return;
    room.phase = 'drafting';
    this.broadcast(room);
  }

  private maybeStartRace(room: Room): void {
    if (room.phase !== 'drafting' && room.phase !== 'ready_check') return;
    const players = [...room.players.values()];
    if (players.length < 1) return;
    const allReady = players.every((p) => p.ready && p.route && p.spawnId);
    if (!allReady) {
      room.phase = players.some((p) => p.ready) ? 'ready_check' : 'drafting';
      this.broadcast(room);
      return;
    }
    this.enterLoading(room);
  }

  private enterLoading(room: Room): void {
    if (room.phase === 'loading' || room.phase === 'running') return;
    room.phase = 'loading';
    for (const p of room.players.values()) p.loadProgress = 0;
    this.clearLoadTimers(room);
    room.loadTimer = setTimeout(() => {
      if (room.phase !== 'loading') return;
      this.startGame(room);
    }, LOAD_TIMEOUT_SEC * 1000);
    this.broadcast(room);
  }

  private maybeFinishLoading(room: Room): void {
    if (room.phase !== 'loading') return;
    const players = [...room.players.values()];
    if (players.length < 1) return;
    if (!players.every((p) => p.loadProgress >= 100)) return;
    this.startGame(room);
  }

  private clearLoadTimers(room: Room): void {
    if (room.loadTimer) clearTimeout(room.loadTimer);
    room.loadTimer = null;
  }

  private startGame(room: Room): void {
    this.clearLoadTimers(room);
    room.phase = 'running';
    const simPlayers = [...room.players.values()].map((p) => ({
      id: p.id,
      nickname: p.nickname,
      heroId: p.heroId,
      color: p.color,
      route: p.route!,
    }));
    room.sim = new GameSimulator(room.map, simPlayers);
    this.broadcast(room);

    const dt = 1 / config.tickHz;
    if (room.tickTimer) clearInterval(room.tickTimer);
    room.tickTimer = setInterval(() => {
      if (!room.sim) return;
      const snap = room.sim.tick(dt);
      room.lastSnapshot = snap;
      this.io.to(room.roomId).emit('game_tick', {
        roomId: room.roomId,
        elapsedSec: snap.elapsedSec,
        cats: snap.cats,
        supplies: snap.supplies,
        phase: room.phase,
      });
      if (snap.finished) {
        room.phase = 'finished';
        if (room.tickTimer) clearInterval(room.tickTimer);
        room.tickTimer = null;
        this.io.to(room.roomId).emit('game_over', {
          roomId: room.roomId,
          leaderboard: snap.leaderboard,
          cats: snap.cats,
          supplies: snap.supplies,
        });
        this.broadcast(room);
        void this.persistMatch(room, snap.leaderboard).catch((err) => {
          console.error('[match] persist failed', err);
        });
      }
    }, 1000 / config.tickHz);
  }

  private async persistMatch(room: Room, leaderboard: LeaderboardEntry[]): Promise<void> {
    const players = leaderboard.map((e) => {
      const p = [...room.players.values()].find((x) => x.id === e.playerId);
      const finishSec = e.finishTime;
      return {
        userId: p?.userId ?? null,
        nickname: e.nickname,
        heroId: e.heroId,
        color: p?.color ?? null,
        spawnId: p?.spawnId ?? null,
        fishFinal: e.fish,
        finishTimeMs:
          finishSec == null || !Number.isFinite(finishSec)
            ? null
            : Math.round(finishSec * 1000),
        place: e.rank,
        pointsAwarded: Math.max(8, 60 - (e.rank - 1) * 8) + Math.min(e.fish, 40),
      };
    });
    await persistFinishedMatch({
      roomId: room.roomId,
      mapId: room.mapId,
      startedAt: room.matchStartedAt ? new Date(room.matchStartedAt) : null,
      players,
    });
  }

  private resetRoom(room: Room): void {
    if (room.tickTimer) clearInterval(room.tickTimer);
    if (room.matchTimer) clearTimeout(room.matchTimer);
    if (room.matchTickTimer) clearInterval(room.matchTickTimer);
    if (room.countdownTimer) clearInterval(room.countdownTimer);
    this.clearPrepTimers(room);
    room.tickTimer = null;
    room.matchTimer = null;
    room.matchTickTimer = null;
    room.countdownTimer = null;
    room.sim = null;
    room.lastSnapshot = null;
    room.phase = 'matchmaking';
    room.matchStartedAt = Date.now();
    room.prepStartedAt = 0;
    room.countdownSec = 0;
    for (const p of room.players.values()) {
      p.ready = false;
      p.prepReady = false;
      p.route = null;
      p.spawnId = null;
      p.rankSeed = Math.random();
      p.loadProgress = 0;
    }
  }

  private destroyRoom(room: Room): void {
    if (room.tickTimer) clearInterval(room.tickTimer);
    if (room.matchTimer) clearTimeout(room.matchTimer);
    if (room.matchTickTimer) clearInterval(room.matchTickTimer);
    if (room.countdownTimer) clearInterval(room.countdownTimer);
    this.clearPrepTimers(room);
    this.clearLoadTimers(room);
    this.rooms.delete(room.roomId);
  }

  private broadcast(room: Room): void {
    for (const player of room.players.values()) {
      const state = this.buildState(room, player.id);
      this.io.to(player.socketId).emit('room_state', state);
    }
  }

  private buildState(room: Room, viewerId: string): RoomState {
    const sorted = [...room.players.values()].sort((a, b) => a.rankSeed - b.rankSeed);
    const players: PlayerPublic[] = sorted.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      heroId: p.heroId,
      color: p.color,
      spawnId: p.spawnId,
      prepReady: p.prepReady,
      ready: p.ready,
      hasRoute: !!p.route,
      routeLength: p.route ? pathLength(p.route) : 0,
      fish:
        room.lastSnapshot?.cats.find((c) => c.playerId === p.id)?.fish ??
        room.map.config.initialFish,
      finished: room.lastSnapshot?.cats.find((c) => c.playerId === p.id)?.finished ?? false,
      finishTime:
        room.lastSnapshot?.cats.find((c) => c.playerId === p.id)?.finishTime ?? null,
      rankSeed: p.rankSeed,
      avatarUrl: p.avatarUrl || FALLBACK_AVATAR,
      heroName: p.heroName || '猫猫选手',
      title: p.title || '猫猫选手',
      loadProgress: p.loadProgress,
    }));

    const revealRoutes = room.phase === 'running' || room.phase === 'finished';
    const routes: Record<string, Point[]> = {};
    for (const p of room.players.values()) {
      if (!p.route) continue;
      if (revealRoutes || p.id === viewerId) routes[p.id] = p.route;
    }

    const timeoutSec = room.map.config.matchTimeoutSec || 60;
    const elapsed = (Date.now() - room.matchStartedAt) / 1000;
    const matchEtaSec =
      room.phase === 'matchmaking' ? Math.max(0, Math.ceil(timeoutSec - elapsed)) : undefined;

    const prepElapsed = (Date.now() - room.prepStartedAt) / 1000;
    const prepEtaSec =
      room.phase === 'prep' && room.prepStartedAt > 0
        ? Math.max(0, Math.ceil(PREP_TIMEOUT_SEC - prepElapsed))
        : undefined;

    // Matchmaking UI only needs lobby stats — skip map geometry every 1s tick
    const slimMatch = room.phase === 'matchmaking';

    return {
      roomId: room.roomId,
      mapId: room.mapId,
      mapName: room.map.name,
      phase: room.phase,
      maxPlayers: room.map.maxPlayers,
      matchStartAt: this.matchStartAt(room.map),
      players,
      config: room.map.config,
      width: slimMatch ? 0 : room.map.width,
      height: slimMatch ? 0 : room.map.height,
      elements: slimMatch
        ? { spawns: [], supplies: [], finish: { x: 0, y: 0 }, decors: [] }
        : room.map.elements,
      routes: slimMatch ? {} : routes,
      cats: slimMatch ? undefined : room.lastSnapshot?.cats,
      supplies: slimMatch ? undefined : room.lastSnapshot?.supplies,
      elapsedSec: slimMatch ? undefined : room.lastSnapshot?.elapsedSec,
      leaderboard: slimMatch ? undefined : room.lastSnapshot?.leaderboard,
      matchEtaSec,
      prepEtaSec,
      countdownSec:
        room.phase === 'countdown' || room.phase === 'scout' ? room.countdownSec : undefined,
    };
  }
}
