import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Server, Socket } from 'socket.io';
import type { ClientEvents, PartyInvitePayload, ServerEvents } from '@catcatcat/shared';
import { RoomManager } from './rooms/room-manager.js';
import { PartyManager } from './rooms/party-manager.js';
import {
  bindSocketUser,
  getSocketIdsForUser,
  getUserIdForSocket,
  unbindSocket,
} from './presence/hub.js';
import { findUserById } from './users/repo.js';
import { areAcceptedFriends } from './users/friendsRepo.js';
import { setPresence } from './users/metaRepo.js';
import { listMaps } from './maps/repo.js';
import { resolvePlayerMeta } from './rooms/player-meta.js';

type AppSocket = Socket<ClientEvents, ServerEvents>;

type PendingInvite = {
  fromUserId: string;
  toUserId: string;
  partyId: string;
  expiresAt: number;
};

const pendingInvites = new Map<string, PendingInvite>();
const INVITE_TTL_MS = 45_000;

function pruneInvite(inviteId: string) {
  pendingInvites.delete(inviteId);
}

function asAck<T>(args: unknown[]): ((res: T) => void) | undefined {
  if (typeof args[0] === 'function') return args[0] as (res: T) => void;
  if (typeof args[1] === 'function') return args[1] as (res: T) => void;
  return undefined;
}


async function userPublic(userId: string) {
  const user = await findUserById(userId);
  if (!user || user.status !== 1) return null;
  return {
    id: user.id,
    nickname: user.nickname,
    avatarUrl: user.avatar_url,
  };
}

export function registerSockets(
  io: Server<ClientEvents, ServerEvents>,
  app: FastifyInstance,
): RoomManager {
  const rooms = new RoomManager(io as Server);
  const parties = new PartyManager(io);

  io.on('connection', (socket: AppSocket) => {
    socket.on('lobby_identify', async (payload, ack) => {
      try {
        const token = (payload?.token ?? '').trim();
        if (!token) {
          ack?.({ ok: false, error: '未登录' });
          return;
        }
        const decoded = await app.jwt.verify<{ sub?: string; role?: string }>(token);
        if (!decoded.sub || decoded.role !== 'user') {
          ack?.({ ok: false, error: '无效的登录凭证' });
          return;
        }
        const user = await findUserById(decoded.sub);
        if (!user || user.status !== 1) {
          ack?.({ ok: false, error: '用户不存在或已禁用' });
          return;
        }
        bindSocketUser(socket.id, user.id);
        await setPresence(user.id, 'online');
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: '登录已过期' });
      }
    });

    socket.on('ensure_party', async (...args: unknown[]) => {
      const ack = asAck<import('@catcatcat/shared').PartyAck>(args);
      try {
        const userId = getUserIdForSocket(socket.id);
        if (!userId) {
          ack?.({ ok: false, error: '请先登录大厅' });
          return;
        }
        const user = await userPublic(userId);
        if (!user) {
          ack?.({ ok: false, error: '用户不存在' });
          return;
        }
        const state = parties.ensureParty(socket.id, user);
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '创建房间失败' });
      }
    });

    socket.on('join_party', async (payload, ack) => {
      try {
        const userId = getUserIdForSocket(socket.id);
        if (!userId) {
          ack?.({ ok: false, error: '请先登录大厅' });
          return;
        }
        const user = await userPublic(userId);
        if (!user) {
          ack?.({ ok: false, error: '用户不存在' });
          return;
        }
        const partyId = (payload?.partyId ?? '').trim();
        if (!partyId) {
          ack?.({ ok: false, error: '缺少房间 ID' });
          return;
        }
        const state = parties.joinParty(socket.id, partyId, user);
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '加入失败' });
      }
    });

    socket.on('leave_party', (...args: unknown[]) => {
      const ack = asAck<{ ok: true } | { ok: false; error: string }>(args);
      parties.leaveParty(socket.id);
      ack?.({ ok: true });
    });

    socket.on('invite_party', async (payload, ack) => {
      try {
        const fromUserId = getUserIdForSocket(socket.id);
        if (!fromUserId) {
          ack?.({ ok: false, error: '请先登录大厅' });
          return;
        }
        const toUserId = (payload?.toUserId ?? '').trim();
        if (!toUserId) {
          ack?.({ ok: false, error: '请指定好友' });
          return;
        }
        if (toUserId === fromUserId) {
          ack?.({ ok: false, error: '不能邀请自己' });
          return;
        }
        const friends = await areAcceptedFriends(fromUserId, toUserId);
        if (!friends) {
          ack?.({ ok: false, error: '只能邀请好友' });
          return;
        }
        const targets = getSocketIdsForUser(toUserId);
        if (targets.length === 0) {
          ack?.({ ok: false, error: '好友当前不在线' });
          return;
        }

        const fromUser = await userPublic(fromUserId);
        if (!fromUser) {
          ack?.({ ok: false, error: '用户不存在' });
          return;
        }

        const state = parties.ensureParty(socket.id, fromUser);
        const inviteId = randomUUID();
        pendingInvites.set(inviteId, {
          fromUserId,
          toUserId,
          partyId: state.partyId,
          expiresAt: Date.now() + INVITE_TTL_MS,
        });
        setTimeout(() => pruneInvite(inviteId), INVITE_TTL_MS);

        const partyPayload: PartyInvitePayload = {
          inviteId,
          partyId: state.partyId,
          fromUserId,
          fromNickname: fromUser.nickname,
          fromAvatar: fromUser.avatarUrl || 'https://ziye993.cn:40014/static/share/CatCatCat/media/design/figma/invite-avatar.png',
          message: '邀请你加入派对赛！',
        };

        for (const sid of targets) {
          io.to(sid).emit('party_invite', partyPayload);
        }
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '邀请失败' });
      }
    });

    socket.on('respond_party_invite', async (payload, ack) => {
      try {
        const me = getUserIdForSocket(socket.id);
        if (!me) {
          ack?.({ ok: false, error: '请先登录大厅' });
          return;
        }
        const inviteId = (payload?.inviteId ?? '').trim();
        const invite = pendingInvites.get(inviteId);
        if (!invite || invite.expiresAt < Date.now()) {
          pendingInvites.delete(inviteId);
          ack?.({ ok: false, error: '邀请已过期' });
          return;
        }
        if (invite.toUserId !== me) {
          ack?.({ ok: false, error: '无权处理该邀请' });
          return;
        }
        pendingInvites.delete(inviteId);

        if (!payload?.accept) {
          const state = parties.getState(invite.partyId);
          if (state) ack?.({ ok: true, state });
          else ack?.({ ok: false, error: '已拒绝邀请' });
          return;
        }

        const user = await userPublic(me);
        if (!user) {
          ack?.({ ok: false, error: '用户不存在' });
          return;
        }
        const state = parties.joinParty(socket.id, invite.partyId, user);
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '处理失败' });
      }
    });

    socket.on('party_update_settings', (payload, ack) => {
      try {
        const state = parties.updateSettings(socket.id, payload ?? {});
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '设置失败' });
      }
    });

    socket.on('party_create_team', (...args: unknown[]) => {
      const ack = asAck<import('@catcatcat/shared').PartyAck>(args);
      try {
        const state = parties.createTeam(socket.id);
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '创建失败' });
      }
    });

    socket.on('party_delete_team', (payload, ack) => {
      try {
        if (!payload?.teamId) {
          ack?.({ ok: false, error: '缺少队伍 ID' });
          return;
        }
        const state = parties.deleteTeam(socket.id, payload.teamId);
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '删除失败' });
      }
    });

    socket.on('party_kick_member', (payload, ack) => {
      try {
        if (!payload?.userId) {
          ack?.({ ok: false, error: '缺少用户 ID' });
          return;
        }
        const state = parties.kickMember(socket.id, payload.userId);
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '踢出失败' });
      }
    });

    socket.on('party_join_team', (payload, ack) => {
      try {
        const state = parties.joinTeam(socket.id, payload?.teamId ?? null);
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '加入失败' });
      }
    });

    socket.on('party_set_ready', (payload, ack) => {
      try {
        const state = parties.setReady(socket.id, Boolean(payload?.ready));
        ack?.({ ok: true, state });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '准备失败' });
      }
    });

    socket.on('party_start_match', async (...args: unknown[]) => {
      const ack = asAck<import('@catcatcat/shared').PartyStartAck>(args);
      try {
        const userId = getUserIdForSocket(socket.id);
        if (!userId) {
          ack?.({ ok: false, error: '请先登录大厅' });
          return;
        }
        const current = parties.getPartyIdForUser(userId);
        const st = current ? parties.getState(current) : null;
        if (st && !st.mapId) {
          const maps = await listMaps();
          const first = maps[0];
          if (!first) {
            ack?.({ ok: false, error: '暂无可用地图' });
            return;
          }
          parties.updateSettings(socket.id, { mapId: first.id, mapName: first.name });
        }
        const result = parties.startMatch(socket.id);
        ack?.({ ok: true, ...result });
      } catch (e) {
        ack?.({ ok: false, error: e instanceof Error ? e.message : '开始失败' });
      }
    });

    socket.on('join_room', async (payload, ack) => {
      try {
        const userId = getUserIdForSocket(socket.id);
        if (userId) await setPresence(userId, 'ingame');
        const meta = await resolvePlayerMeta(userId, payload.heroId);
        const state = await rooms.joinRoom(socket.id, payload.mapId, payload.nickname, meta);
        await socket.join(state.roomId);
        ack?.({ ok: true });
        socket.emit('room_state', state);
      } catch (e) {
        const message = e instanceof Error ? e.message : '加入失败';
        ack?.({ ok: false, error: message });
        socket.emit('error_message', { message });
      }
    });

    socket.on('leave_room', (ack) => {
      rooms.leaveBySocket(socket.id);
      const userId = getUserIdForSocket(socket.id);
      if (userId) void setPresence(userId, 'online');
      ack?.({ ok: true });
    });

    socket.on('select_spawn', (payload, ack) => {
      try {
        const state = rooms.selectSpawn(socket.id, payload.spawnId);
        ack?.({ ok: true });
        socket.emit('room_state', state);
      } catch (e) {
        const message = e instanceof Error ? e.message : '选择失败';
        ack?.({ ok: false, error: message });
        socket.emit('error_message', { message });
      }
    });

    socket.on('update_route', (payload, ack) => {
      try {
        const state = rooms.updateRoute(socket.id, payload.points);
        ack?.({ ok: true });
        socket.emit('room_state', state);
      } catch (e) {
        const message = e instanceof Error ? e.message : '路线无效';
        ack?.({ ok: false, error: message });
        socket.emit('error_message', { message });
      }
    });

    socket.on('set_prep_ready', (payload, ack) => {
      try {
        const state = rooms.setPrepReady(socket.id, payload.ready);
        ack?.({ ok: true });
        socket.emit('room_state', state);
      } catch (e) {
        const message = e instanceof Error ? e.message : '准备失败';
        ack?.({ ok: false, error: message });
        socket.emit('error_message', { message });
      }
    });

    socket.on('set_ready', (payload, ack) => {
      try {
        const state = rooms.setReady(socket.id, payload.ready);
        ack?.({ ok: true });
        socket.emit('room_state', state);
      } catch (e) {
        const message = e instanceof Error ? e.message : '准备失败';
        ack?.({ ok: false, error: message });
        socket.emit('error_message', { message });
      }
    });

    socket.on('report_load_progress', (payload, ack) => {
      try {
        const state = rooms.setLoadProgress(socket.id, payload.progress);
        ack?.({ ok: true });
        socket.emit('room_state', state);
      } catch (e) {
        const message = e instanceof Error ? e.message : '上报失败';
        ack?.({ ok: false, error: message });
        socket.emit('error_message', { message });
      }
    });

    socket.on('invite_rematch', (ack) => {
      try {
        rooms.inviteRematch(socket.id);
        ack?.({ ok: true });
      } catch (e) {
        const message = e instanceof Error ? e.message : '邀请失败';
        ack?.({ ok: false, error: message });
        socket.emit('error_message', { message });
      }
    });

    socket.on('disconnect', () => {
      parties.leaveParty(socket.id);
      rooms.leaveBySocket(socket.id);
      const lastUserId = unbindSocket(socket.id);
      if (lastUserId) void setPresence(lastUserId, 'offline');
    });
  });

  return rooms;
}
