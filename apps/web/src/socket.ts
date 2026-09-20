import { io, Socket } from 'socket.io-client';
import type { ClientEvents, ServerEvents } from '@catcatcat/shared';
import { getAuthToken } from './auth/session';

const URL = import.meta.env.VITE_SOCKET_URL ?? undefined;

let socket: Socket<ServerEvents, ClientEvents> | null = null;
let identifyPromise: Promise<boolean> | null = null;

export function getSocket(): Socket<ServerEvents, ClientEvents> {
  if (!socket) {
    socket = io(URL, {
      autoConnect: true,
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

/** Bind this browser tab to the logged-in user so party invites can be delivered. */
export function identifyLobby(): Promise<boolean> {
  const token = getAuthToken();
  if (!token) return Promise.resolve(false);

  if (identifyPromise) return identifyPromise;

  identifyPromise = new Promise((resolve) => {
    const s = getSocket();
    const run = () => {
      s.emit('lobby_identify', { token }, (ack) => {
        identifyPromise = null;
        resolve(Boolean(ack?.ok));
      });
    };
    if (s.connected) run();
    else s.once('connect', run);
  });

  return identifyPromise;
}
