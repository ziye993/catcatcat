import { getAuthToken } from '../auth/session';
import { getSocket, identifyLobby } from '../socket';
import type { PartyRoomState } from '@catcatcat/shared';

/** Create/ensure party + invite friend. Returns party state for navigation. */
export function sendPartyInvite(toUserId: string): Promise<PartyRoomState> {
  return new Promise((resolve, reject) => {
    const token = getAuthToken();
    if (!token) {
      reject(new Error('请先登录'));
      return;
    }
    const socket = getSocket();
    void identifyLobby().then((ok) => {
      if (!ok) {
        reject(new Error('请先登录'));
        return;
      }
      socket.emit('invite_party', { toUserId }, (ack) => {
        if (ack && ack.ok) resolve(ack.state);
        else reject(new Error(ack && !ack.ok ? ack.error : '邀请失败'));
      });
    });
  });
}

export function ensurePartyRoom(): Promise<PartyRoomState> {
  return new Promise((resolve, reject) => {
    const token = getAuthToken();
    if (!token) {
      reject(new Error('请先登录'));
      return;
    }
    const socket = getSocket();
    void identifyLobby().then((ok) => {
      if (!ok) {
        reject(new Error('请先登录'));
        return;
      }
      socket.emit('ensure_party', (ack) => {
        if (ack && ack.ok) resolve(ack.state);
        else reject(new Error(ack && !ack.ok ? ack.error : '创建房间失败'));
      });
    });
  });
}
