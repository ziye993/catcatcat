/** In-memory lobby presence: userId ↔ socketIds (multi-tab safe). */

const userSockets = new Map<string, Set<string>>();
const socketUser = new Map<string, string>();

export function bindSocketUser(socketId: string, userId: string): void {
  const prev = socketUser.get(socketId);
  if (prev && prev !== userId) {
    unbindSocket(socketId);
  }
  socketUser.set(socketId, userId);
  let set = userSockets.get(userId);
  if (!set) {
    set = new Set();
    userSockets.set(userId, set);
  }
  set.add(socketId);
}

/** @returns userId if this was their last socket */
export function unbindSocket(socketId: string): string | null {
  const userId = socketUser.get(socketId);
  if (!userId) return null;
  socketUser.delete(socketId);
  const set = userSockets.get(userId);
  if (!set) return userId;
  set.delete(socketId);
  if (set.size === 0) {
    userSockets.delete(userId);
    return userId;
  }
  return null;
}

export function getUserIdForSocket(socketId: string): string | undefined {
  return socketUser.get(socketId);
}

export function getSocketIdsForUser(userId: string): string[] {
  const set = userSockets.get(userId);
  return set ? [...set] : [];
}

export function isUserOnline(userId: string): boolean {
  return (userSockets.get(userId)?.size ?? 0) > 0;
}
