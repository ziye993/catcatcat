import { randomUUID } from 'node:crypto';
import type { Server } from 'socket.io';
import type {
  ClientEvents,
  PartyMember,
  PartyMode,
  PartyRoomState,
  PartyTeam,
  ServerEvents,
} from '@catcatcat/shared';

type Io = Server<ClientEvents, ServerEvents>;

type PartyMemberRuntime = PartyMember & { socketId: string };

type PartyRuntime = {
  partyId: string;
  hostUserId: string;
  mode: PartyMode;
  mapId: string | null;
  mapName: string;
  maxPlayers: number;
  members: Map<string, PartyMemberRuntime>;
  teams: PartyTeam[];
};

const TEAM_NAMES = ['队伍一', '队伍二', '队伍三', '队伍四', '队伍五', '队伍六', '队伍七', '队伍八'];

function maxTeamsFor(maxPlayers: number): number {
  return Math.max(1, Math.floor(maxPlayers / 2));
}

function socketRoom(partyId: string) {
  return `party:${partyId}`;
}

export class PartyManager {
  private parties = new Map<string, PartyRuntime>();
  private socketToParty = new Map<string, string>();
  private userToParty = new Map<string, string>();

  constructor(private io: Io) {}

  getPartyIdForUser(userId: string): string | undefined {
    return this.userToParty.get(userId);
  }

  getState(partyId: string): PartyRoomState | null {
    const p = this.parties.get(partyId);
    return p ? this.toState(p) : null;
  }

  ensureParty(
    socketId: string,
    user: { id: string; nickname: string; avatarUrl: string | null },
  ): PartyRoomState {
    const existingId = this.userToParty.get(user.id);
    if (existingId) {
      const party = this.parties.get(existingId);
      if (party) {
        this.bindSocket(socketId, party, user.id);
        return this.toState(party);
      }
    }

    const partyId = randomUUID();
    const party: PartyRuntime = {
      partyId,
      hostUserId: user.id,
      mode: 'team',
      mapId: null,
      mapName: '猫猫花园',
      maxPlayers: 8,
      members: new Map(),
      teams: [
        {
          id: randomUUID(),
          name: TEAM_NAMES[0],
          memberIds: [user.id],
        },
      ],
    };
    party.members.set(user.id, {
      userId: user.id,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png',
      heroId: null,
      ready: true,
      isHost: true,
      teamId: party.teams[0].id,
      socketId,
    });
    this.parties.set(partyId, party);
    this.bindSocket(socketId, party, user.id);
    this.broadcast(party);
    return this.toState(party);
  }

  joinParty(
    socketId: string,
    partyId: string,
    user: { id: string; nickname: string; avatarUrl: string | null },
  ): PartyRoomState {
    const party = this.parties.get(partyId);
    if (!party) throw new Error('房间不存在或已解散');
    if (party.members.size >= party.maxPlayers && !party.members.has(user.id)) {
      throw new Error('房间已满');
    }

    // leave previous party if any
    const prev = this.userToParty.get(user.id);
    if (prev && prev !== partyId) {
      this.leaveParty(socketId);
    }

    const existing = party.members.get(user.id);
    if (existing) {
      existing.socketId = socketId;
      existing.nickname = user.nickname;
      existing.avatarUrl = user.avatarUrl || existing.avatarUrl;
    } else {
      let teamId: string | null = null;
      if (party.mode === 'team' && party.teams[0]) {
        teamId = party.teams[0].id;
        if (!party.teams[0].memberIds.includes(user.id)) {
          party.teams[0].memberIds.push(user.id);
        }
      }
      party.members.set(user.id, {
        userId: user.id,
        nickname: user.nickname,
        avatarUrl: user.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/home-avatar.png',
        heroId: null,
        ready: false,
        isHost: party.hostUserId === user.id,
        teamId,
        socketId,
      });
    }

    this.bindSocket(socketId, party, user.id);
    this.broadcast(party);
    return this.toState(party);
  }

  leaveParty(socketId: string): void {
    const partyId = this.socketToParty.get(socketId);
    if (!partyId) return;
    const party = this.parties.get(partyId);
    this.socketToParty.delete(socketId);
    if (!party) return;

    let leftUserId: string | null = null;
    for (const [uid, m] of party.members) {
      if (m.socketId === socketId) {
        leftUserId = uid;
        break;
      }
    }
    if (!leftUserId) return;

    party.members.delete(leftUserId);
    this.userToParty.delete(leftUserId);
    for (const t of party.teams) {
      t.memberIds = t.memberIds.filter((id) => id !== leftUserId);
    }
    party.teams = party.teams.filter((t) => t.memberIds.length > 0 || t.id === party.teams[0]?.id);

    if (party.members.size === 0) {
      this.parties.delete(partyId);
      return;
    }

    if (party.hostUserId === leftUserId) {
      const next = [...party.members.values()][0];
      party.hostUserId = next.userId;
      next.isHost = true;
      next.ready = true;
    }

    this.broadcast(party);
  }

  updateSettings(
    socketId: string,
    patch: Partial<Pick<PartyRoomState, 'mode' | 'mapId' | 'mapName' | 'maxPlayers'>>,
  ): PartyRoomState {
    const party = this.requireHost(socketId);
    if (patch.mode && patch.mode !== party.mode) {
      party.mode = patch.mode;
      if (patch.mode === 'solo') {
        for (const m of party.members.values()) m.teamId = null;
        party.teams = [];
      } else if (party.teams.length === 0) {
        const team: PartyTeam = {
          id: randomUUID(),
          name: TEAM_NAMES[0],
          memberIds: [...party.members.keys()],
        };
        party.teams = [team];
        for (const m of party.members.values()) m.teamId = team.id;
      }
    }
    if (patch.mapId !== undefined) party.mapId = patch.mapId;
    if (patch.mapName !== undefined) party.mapName = patch.mapName;
    if (patch.maxPlayers !== undefined) {
      const n = Math.min(60, Math.max(2, Math.floor(patch.maxPlayers)));
      if (n < party.members.size) throw new Error('最大人数不能小于当前人数');
      party.maxPlayers = n;
      while (party.teams.length > maxTeamsFor(n)) {
        const last = party.teams.pop();
        if (!last) break;
        const fallback = party.teams[0];
        if (fallback) {
          for (const uid of last.memberIds) {
            fallback.memberIds.push(uid);
            const m = party.members.get(uid);
            if (m) m.teamId = fallback.id;
          }
        }
      }
    }
    this.broadcast(party);
    return this.toState(party);
  }

  createTeam(socketId: string): PartyRoomState {
    const party = this.requireHost(socketId);
    if (party.mode !== 'team') throw new Error('自由竞速无需创建队伍');
    const max = maxTeamsFor(party.maxPlayers);
    if (party.teams.length >= max) throw new Error(`最多可创建 ${max} 支队伍`);
    const name = TEAM_NAMES[party.teams.length] ?? `队伍${party.teams.length + 1}`;
    party.teams.push({ id: randomUUID(), name, memberIds: [] });
    this.broadcast(party);
    return this.toState(party);
  }

  deleteTeam(socketId: string, teamId: string): PartyRoomState {
    const party = this.requireHost(socketId);
    if (party.mode !== 'team') throw new Error('自由竞速无需删除队伍');
    const team = party.teams.find((t) => t.id === teamId);
    if (!team) throw new Error('队伍不存在');
    if (team.memberIds.length > 0) throw new Error('只能删除空队伍');
    if (party.teams.length <= 1) throw new Error('至少保留一支队伍');
    party.teams = party.teams.filter((t) => t.id !== teamId);
    this.broadcast(party);
    return this.toState(party);
  }

  kickMember(socketId: string, targetUserId: string): PartyRoomState {
    const party = this.requireHost(socketId);
    const me = this.memberBySocket(party, socketId);
    if (!me) throw new Error('不在房间中');
    if (targetUserId === me.userId) throw new Error('不能踢出自己');
    const target = party.members.get(targetUserId);
    if (!target) throw new Error('玩家不在房间中');
    if (target.isHost) throw new Error('不能踢出房主');

    const targetSocketId = target.socketId;
    party.members.delete(targetUserId);
    this.userToParty.delete(targetUserId);
    this.socketToParty.delete(targetSocketId);
    for (const t of party.teams) {
      t.memberIds = t.memberIds.filter((id) => id !== targetUserId);
    }
    void this.io.sockets.sockets.get(targetSocketId)?.leave(socketRoom(party.partyId));
    this.io.to(targetSocketId).emit('party_kicked', {
      partyId: party.partyId,
      reason: '你被房主请出了房间',
    });

    this.broadcast(party);
    return this.toState(party);
  }

  joinTeam(socketId: string, teamId: string | null): PartyRoomState {
    const party = this.requireMember(socketId);
    if (party.mode !== 'team') throw new Error('当前为自由竞速');
    const me = this.memberBySocket(party, socketId);
    if (!me) throw new Error('不在房间中');

    if (me.teamId) {
      const old = party.teams.find((t) => t.id === me.teamId);
      if (old) old.memberIds = old.memberIds.filter((id) => id !== me.userId);
    }

    if (!teamId) {
      me.teamId = null;
    } else {
      const team = party.teams.find((t) => t.id === teamId);
      if (!team) throw new Error('队伍不存在');
      // soft cap ~2 per team preferred; allow filling until room full
      const softCap = Math.max(2, Math.ceil(party.maxPlayers / Math.max(1, party.teams.length)));
      if (team.memberIds.length >= softCap) throw new Error('该队伍已满');
      if (!team.memberIds.includes(me.userId)) team.memberIds.push(me.userId);
      me.teamId = teamId;
    }
    this.broadcast(party);
    return this.toState(party);
  }

  setReady(socketId: string, ready: boolean): PartyRoomState {
    const party = this.requireMember(socketId);
    const me = this.memberBySocket(party, socketId);
    if (!me) throw new Error('不在房间中');
    me.ready = ready || me.isHost;
    this.broadcast(party);
    return this.toState(party);
  }

  startMatch(socketId: string): { mapId: string; partyId: string } {
    const party = this.requireHost(socketId);
    if (!party.mapId) throw new Error('请先选择赛道地图');
    if (party.members.size < 1) throw new Error('房间里还没有人');
    for (const m of party.members.values()) {
      if (!m.ready && !m.isHost) throw new Error('还有队员未准备');
    }
    if (party.mode === 'team') {
      const filled = party.teams.filter((t) => t.memberIds.length > 0);
      if (filled.length < 1) throw new Error('请至少有一支队伍');
    }
    const payload = { mapId: party.mapId, partyId: party.partyId };
    this.io.to(socketRoom(party.partyId)).emit('party_match_start', payload);
    return payload;
  }

  private bindSocket(socketId: string, party: PartyRuntime, userId: string) {
    const prevParty = this.socketToParty.get(socketId);
    if (prevParty && prevParty !== party.partyId) {
      void this.io.sockets.sockets.get(socketId)?.leave(socketRoom(prevParty));
    }
    this.socketToParty.set(socketId, party.partyId);
    this.userToParty.set(userId, party.partyId);
    void this.io.sockets.sockets.get(socketId)?.join(socketRoom(party.partyId));
  }

  private requireMember(socketId: string): PartyRuntime {
    const partyId = this.socketToParty.get(socketId);
    if (!partyId) throw new Error('你还不在房间里');
    const party = this.parties.get(partyId);
    if (!party) throw new Error('房间不存在');
    return party;
  }

  private requireHost(socketId: string): PartyRuntime {
    const party = this.requireMember(socketId);
    const me = this.memberBySocket(party, socketId);
    if (!me || !me.isHost) throw new Error('只有房主可以操作');
    return party;
  }

  private memberBySocket(party: PartyRuntime, socketId: string) {
    for (const m of party.members.values()) {
      if (m.socketId === socketId) return m;
    }
    return null;
  }

  private broadcast(party: PartyRuntime) {
    this.io.to(socketRoom(party.partyId)).emit('party_state', this.toState(party));
  }

  private toState(party: PartyRuntime): PartyRoomState {
    return {
      partyId: party.partyId,
      hostUserId: party.hostUserId,
      mode: party.mode,
      mapId: party.mapId,
      mapName: party.mapName,
      maxPlayers: party.maxPlayers,
      maxTeams: maxTeamsFor(party.maxPlayers),
      members: [...party.members.values()].map(({ socketId: _s, ...m }) => m),
      teams: party.teams.map((t) => ({ ...t, memberIds: [...t.memberIds] })),
    };
  }
}
