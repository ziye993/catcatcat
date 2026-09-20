import type { RoomPhase } from '@catcatcat/shared';

export type RoomPage = 'match' | 'plan' | 'load' | 'play';

export function joinRoomPayload(mapId: string, nickname: string) {
  return {
    mapId,
    nickname,
    heroId: localStorage.getItem('cat_hero') || undefined,
  };
}

export function roomPageForPhase(phase: RoomPhase): RoomPage {
  if (phase === 'matchmaking') return 'match';
  if (phase === 'loading') return 'load';
  if (phase === 'running' || phase === 'finished') return 'play';
  return 'plan';
}

export function roomPath(phase: RoomPhase, mapId: string, nickname: string): string {
  const q = `?nick=${encodeURIComponent(nickname)}`;
  const page = roomPageForPhase(phase);
  if (page === 'match') return `/match/${mapId}${q}`;
  if (page === 'load') return `/load/${mapId}${q}`;
  if (page === 'play') return `/play/${mapId}${q}`;
  return `/room/${mapId}${q}`;
}
