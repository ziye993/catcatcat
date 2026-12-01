import type { DecorKind, SupplyType } from './mapItems.js';

export type { DecorKind, SupplyType } from './mapItems.js';

export type Point = { x: number; y: number };

export type SpawnPoint = { id: string; x: number; y: number };
export type SupplyStation = {
  id: string;
  x: number;
  y: number;
  fish: number;
  /** Contestable supply family; more kinds later (not only fish art). */
  supplyType?: SupplyType;
};
export type FinishPoint = { x: number; y: number };
export type DecorElement = {
  id: string;
  kind: DecorKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
};

export type BezierKnotPayload = {
  p: Point;
  hIn: Point;
  hOut: Point;
  smooth?: boolean;
};

export type TownSpritePayload = {
  uid: string;
  id: string;
  x: number;
  y: number;
  width: number;
  rotate?: number;
  flip?: boolean;
  tint?: string;
  src?: string;
  /** Runtime atlas resolution: src is an idle animation/sprite sheet rather than a cover still. */
  assetAnimated?: boolean;
  contour?: BezierKnotPayload[];
};

export type TownRiverPayload = {
  uid: string;
  width: number;
  style?: 'river' | 'road';
  knots: BezierKnotPayload[];
};

export type TownCoastPayload = {
  knots: BezierKnotPayload[];
  infiniteSea?: boolean;
  seaWidth?: number;
  seaHeight?: number;
  autoSea?: boolean;
};

export type TerrainMaterial = 'grass' | 'sand' | 'snow';
/** Polygon rings: first ring is the outline, remaining rings are cut-outs. */
export type TerrainRegion = {
  uid: string;
  material: TerrainMaterial;
  polygons: [number, number][][][];
};
export type TerrainIsland = {
  uid: string;
  name: string;
  knots: BezierKnotPayload[];
  material: TerrainMaterial;
  regions: TerrainRegion[];
};

/** cat-core town arrange layout persisted with each map. */
export type TownLayoutPayload = {
  islands?: TerrainIsland[];
  sprites: TownSpritePayload[];
  rivers: TownRiverPayload[];
  /** Optional per-map coastline; new maps start as a circular island. */
  coast?: TownCoastPayload;
};

export type MapElements = {
  spawns: SpawnPoint[];
  supplies: SupplyStation[];
  finish: FinishPoint;
  decors: DecorElement[];
  layout?: TownLayoutPayload;
};

export type MapConfig = {
  initialFish: number;
  pxPerFish: number;
  moveSpeedPx: number;
  robPercent: number;
  /** Body-contact distance (≈ 2 × cat radius). */
  collisionRadius: number;
  leaderboardSize: number;
  minFishAfterRob: number;
  robCooldownSec: number;
  maxGameDurationSec: number;
  supplyRadius: number;
  finishRadius: number;
  /** Proximity to play-zone decor to start a detour. */
  playRadius: number;
  /** Drawn cat body radius (visual + collision helper). */
  catRadius: number;
  /** 匹配人数达到此值即可进入准备（默认约 maxPlayers*0.8） */
  matchStartAt: number;
  /** 匹配最长等待秒数，超时后有人即可开 */
  matchTimeoutSec: number;
  /** 击掌后、抢点倒计时前：自由看图秒数（无蒙层） */
  scoutSec: number;
  /** 背景图 URL，默认 https://ziye993.cn:40014/static/share/CatCatCat/media/bg.png */
  backgroundUrl: string;
};

export const DEFAULT_MAP_CONFIG: MapConfig = {
  initialFish: 100,
  pxPerFish: 20,
  moveSpeedPx: 40,
  robPercent: 0.2,
  collisionRadius: 24,
  leaderboardSize: 5,
  minFishAfterRob: 1,
  robCooldownSec: 10,
  maxGameDurationSec: 600,
  supplyRadius: 28,
  finishRadius: 32,
  playRadius: 40,
  catRadius: 12,
  matchStartAt: 0, // 0 = 按 maxPlayers*0.8 计算
  matchTimeoutSec: 60,
  scoutSec: 20,
  backgroundUrl: 'https://ziye993.cn:40014/static/share/CatCatCat/media/bg.png',
};

export type GameMap = {
  id: string;
  name: string;
  width: number;
  height: number;
  maxPlayers: number;
  config: MapConfig;
  elements: MapElements;
  createdAt: string;
  updatedAt: string;
};

export type MapSummary = {
  id: string;
  name: string;
  width: number;
  height: number;
  maxPlayers: number;
  matchStartAt: number;
};

export type RoomPhase =
  | 'matchmaking'
  | 'prep'
  | 'scout'
  | 'countdown'
  | 'spawn_race'
  | 'drafting'
  | 'ready_check'
  | 'loading'
  | 'running'
  | 'finished';

export type PlayerPublic = {
  id: string;
  nickname: string;
  /** Selected character identity; never inferred from player color or nickname. */
  heroId: string | null;
  color: string;
  spawnId: string | null;
  /** 开局前猫爪准备 */
  prepReady: boolean;
  /** 路线画完后的准备 */
  ready: boolean;
  hasRoute: boolean;
  routeLength: number;
  fish: number;
  finished: boolean;
  finishTime: number | null;
  /** 开局随机榜顺序（越小越靠前） */
  rankSeed: number;
  avatarUrl: string;
  /** 所选英雄天赋/职业，加载页副标题 */
  heroName: string;
  /** 积分榜称号 */
  title: string;
  /** 加载页 0–100 */
  loadProgress: number;
};

export type CatStatus =
  | 'moving'
  | 'collecting'
  | 'playing'
  | 'fighting'
  | 'finished';

export type CatState = {
  playerId: string;
  x: number;
  y: number;
  fish: number;
  status: CatStatus;
  supplyId: string | null;
  /** Active play-zone decor id while playing */
  playZoneId: string | null;
  pathProgress: number;
  /** Accumulated speed boost percent from play sessions (e.g. 2 → +2%). */
  speedBoostPercent: number;
  finished: boolean;
  finishTime: number | null;
};

export type SupplyRuntime = {
  id: string;
  x: number;
  y: number;
  remaining: number;
  capacity: number;
  supplyType: SupplyType;
};

export type RoomState = {
  roomId: string;
  mapId: string;
  mapName: string;
  phase: RoomPhase;
  maxPlayers: number;
  matchStartAt: number;
  players: PlayerPublic[];
  config: MapConfig;
  width: number;
  height: number;
  elements: MapElements;
  routes?: Record<string, Point[]>;
  cats?: CatState[];
  supplies?: SupplyRuntime[];
  elapsedSec?: number;
  leaderboard?: LeaderboardEntry[];
  /** 匹配剩余预估秒 */
  matchEtaSec?: number;
  /** 猫爪确认剩余秒 */
  prepEtaSec?: number;
  /** 倒计时剩余秒（scout 看图 / countdown 3-2-1） */
  countdownSec?: number;
};

export type LeaderboardEntry = {
  rank: number;
  playerId: string;
  nickname: string;
  /** The character used in this match, including custom atlas character IDs. */
  heroId: string | null;
  color: string;
  fish: number;
  finishTime: number | null;
};

export type GameTickPayload = {
  roomId: string;
  elapsedSec: number;
  cats: CatState[];
  supplies: SupplyRuntime[];
  phase: RoomPhase;
};

export type GameOverPayload = {
  roomId: string;
  leaderboard: LeaderboardEntry[];
  cats: CatState[];
  supplies: SupplyRuntime[];
};

/** Client -> Server */
export type ClientEvents = {
  join_room: (
    payload: { mapId: string; nickname: string; heroId?: string },
    ack?: (res: AckResult) => void,
  ) => void;
  leave_room: (ack?: (res: AckResult) => void) => void;
  select_spawn: (payload: { spawnId: string }, ack?: (res: AckResult) => void) => void;
  update_route: (payload: { points: Point[] }, ack?: (res: AckResult) => void) => void;
  set_prep_ready: (payload: { ready: boolean }, ack?: (res: AckResult) => void) => void;
  set_ready: (payload: { ready: boolean }, ack?: (res: AckResult) => void) => void;
  /** 加载页：上报本机模型/场景加载进度 */
  report_load_progress: (payload: { progress: number }, ack?: (res: AckResult) => void) => void;
  /** 结算页：邀请同局其他人再匹配同一张图 */
  invite_rematch: (ack?: (res: AckResult) => void) => void;
  /** 大厅：用 JWT 绑定 socket ↔ 账号，用于好友邀请推送 */
  lobby_identify: (payload: { token: string }, ack?: (res: AckResult) => void) => void;
  /** 创建/确保自己有一个派对房间（房主） */
  ensure_party: (ack?: (res: PartyAck) => void) => void;
  /** 加入派对房间 */
  join_party: (payload: { partyId: string }, ack?: (res: PartyAck) => void) => void;
  /** 离开派对房间 */
  leave_party: (ack?: (res: AckResult) => void) => void;
  /** 大厅：邀请好友加入派对赛 */
  invite_party: (payload: { toUserId: string }, ack?: (res: PartyAck) => void) => void;
  /** 大厅：接受 / 拒绝派对邀请 */
  respond_party_invite: (
    payload: { inviteId: string; accept: boolean },
    ack?: (res: PartyAck) => void,
  ) => void;
  /** 房主：切换模式 / 地图 / 人数上限 */
  party_update_settings: (
    payload: Partial<Pick<PartyRoomState, 'mode' | 'mapId' | 'mapName' | 'maxPlayers'>>,
    ack?: (res: PartyAck) => void,
  ) => void;
  /** 房主：创建新队伍（仅组队对抗） */
  party_create_team: (ack?: (res: PartyAck) => void) => void;
  /** 房主：删除空队伍（仅组队对抗） */
  party_delete_team: (payload: { teamId: string }, ack?: (res: PartyAck) => void) => void;
  /** 加入某支队伍（组队对抗）；teamId 空则退出队伍 */
  party_join_team: (payload: { teamId: string | null }, ack?: (res: PartyAck) => void) => void;
  /** 房主：踢出房间成员 */
  party_kick_member: (payload: { userId: string }, ack?: (res: PartyAck) => void) => void;
  /** 切换准备状态 */
  party_set_ready: (payload: { ready: boolean }, ack?: (res: PartyAck) => void) => void;
  /** 房主：全员进匹配 */
  party_start_match: (ack?: (res: PartyStartAck) => void) => void;
};

export type RematchInvitePayload = {
  fromPlayerId: string;
  fromNickname: string;
  mapId: string;
  mapName: string;
};

/** 自由竞速 = 各自为战；组队对抗 = 可建队同阵营 */
export type PartyMode = 'solo' | 'team';

export type PartyMember = {
  userId: string;
  nickname: string;
  avatarUrl: string;
  heroId: string | null;
  ready: boolean;
  isHost: boolean;
  /** 组队对抗下的队伍；自由竞速恒为 null */
  teamId: string | null;
};

export type PartyTeam = {
  id: string;
  name: string;
  memberIds: string[];
};

export type PartyRoomState = {
  partyId: string;
  hostUserId: string;
  mode: PartyMode;
  mapId: string | null;
  mapName: string;
  maxPlayers: number;
  members: PartyMember[];
  teams: PartyTeam[];
  /** 最多可建队伍数 = floor(maxPlayers / 2)，两人一队 */
  maxTeams: number;
};

export type PartyInvitePayload = {
  inviteId: string;
  partyId: string;
  fromUserId: string;
  fromNickname: string;
  fromAvatar: string;
  message: string;
};

export type PartyAck = { ok: true; state: PartyRoomState } | { ok: false; error: string };
export type PartyStartAck =
  | { ok: true; mapId: string; partyId: string }
  | { ok: false; error: string };

/** Server -> Client */
export type ServerEvents = {
  room_state: (state: RoomState) => void;
  game_tick: (payload: GameTickPayload) => void;
  game_over: (payload: GameOverPayload) => void;
  error_message: (payload: { message: string }) => void;
  /** 未确认准备被踢出 / 匹配惩罚 */
  kicked: (payload: { reason: string; penaltySec?: number }) => void;
  /** 同局有人喊你再来一局 */
  rematch_invite: (payload: RematchInvitePayload) => void;
  /** 好友发来的派对赛邀请（只推给被邀请人） */
  party_invite: (payload: PartyInvitePayload) => void;
  /** 派对房间状态同步 */
  party_state: (state: PartyRoomState) => void;
  /** 房主开始匹配：全员跳转选猫/匹配 */
  party_match_start: (payload: { mapId: string; partyId: string }) => void;
  /** 被房主踢出派对房间 */
  party_kicked: (payload: { partyId: string; reason: string }) => void;
};

export type AckResult = { ok: true } | { ok: false; error: string };

export type AdminLoginRequest = { password: string };
export type AdminLoginResponse = { token: string };

export type UpsertMapRequest = {
  name: string;
  width: number;
  height: number;
  maxPlayers: number;
  config: MapConfig;
  elements: MapElements;
};

export function defaultMatchStartAt(maxPlayers: number): number {
  return Math.max(1, Math.ceil(maxPlayers * 0.8));
}
