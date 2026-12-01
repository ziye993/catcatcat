import type {
  AtlasCategory,
  AtlasEntry,
  GameMap,
  MapSummary,
  UpsertAtlasEntryRequest,
  UpsertMapRequest,
} from '@catcatcat/shared';
import type { AuthUser } from './auth/session';

const BASE = import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? '/api' : '');

export type MapSummaryLike = Pick<MapSummary, 'id' | 'name' | 'maxPlayers'>;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    const message =
      body.error && body.error !== 'Bad Request' && body.error !== 'Internal Server Error'
        ? body.error
        : body.message ?? body.error ?? `请求失败 ${res.status}`;
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export function listMaps() {
  return request<MapSummary[]>('/maps');
}

export function getMap(id: string) {
  return request<GameMap>(`/maps/${id}`, { cache: 'no-store' });
}

export function loginWithAccount(account: string, password: string) {
  return request<{ token: string; user: AuthUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ account, password }),
  });
}

export function loginWithEmail(email: string, password: string) {
  return loginWithAccount(email, password);
}

export function fetchMe(token: string) {
  return request<{ user: AuthUser }>('/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export type DiaryItem = {
  id: number;
  playDate: string;
  matchType: string;
  placeLabel: string;
  medalEmoji: string | null;
  pointsDelta: number;
  isHighlight: boolean;
};

export type MedalItem = {
  code: string;
  title: string;
  description: string;
  iconUrl: string;
  locked: boolean;
  unlockedAt: string | null;
};

export type FullProfile = {
  user: AuthUser;
  catName: string | null;
  bio: string | null;
  gender: string;
  birthday: string | null;
  region: string | null;
  points: number;
  wins: number;
  matchesPlayed: number;
  likesReceived: number;
  winStreak: number;
  bestWinStreak: number;
  fishLifetime: number;
  selectedHeroId: string | null;
  presence: string;
  rank: number | null;
  registeredAt: string;
  diary: DiaryItem[];
  medals: MedalItem[];
  photos: AlbumPhoto[];
};

export type DailyRankRow = {
  userId: string;
  nickname: string;
  catName: string | null;
  avatarUrl: string | null;
  score: number;
  rankNo: number;
  isChampion: boolean;
};

export function fetchMyProfile(token: string) {
  return request<{ profile: FullProfile }>('/auth/profile', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function fetchUserProfile(userId: string) {
  return request<{ profile: FullProfile }>(`/users/${userId}/profile`);
}

export function fetchDailyRankings(date?: string) {
  const q = date ? `?date=${encodeURIComponent(date)}` : '';
  return request<{ boardDate: string; rows: DailyRankRow[]; champion: DailyRankRow | null }>(
    `/rankings/daily${q}`,
  );
}

export function fetchHomeStars(limit = 5) {
  return request<{
    boardDate: string;
    champion: DailyRankRow | null;
    stars: DailyRankRow[];
  }>(`/home/stars?limit=${limit}`);
}

export type MatchRankRow = {
  userId: string | null;
  nickname: string;
  avatarUrl: string | null;
  fish: number;
  finishTimeMs: number | null;
  place: number | null;
  pointsAwarded: number;
  displayFish: number;
  displayTime: string;
  crown: boolean;
};

export function fetchMatchRanking(category: 'fish' | 'speed' | 'party') {
  return request<{
    matchId: string | null;
    category: string;
    rows: MatchRankRow[];
  }>(`/rankings/match/${category}`);
}

export type HeroDto = {
  id: string;
  name: string;
  breed: string;
  talent: string;
  avatar: string;
  speed: number;
  agility: number;
  stamina: number;
  luck: number;
  modelUrl: string;
  fixedAnims: Record<string, string>;
};

export function fetchHeroes() {
  return request<{ heroes: HeroDto[] }>('/heroes', { cache: 'no-store' });
}

export type FriendApiRow = {
  id: string;
  friendshipId: number;
  name: string;
  badge: string;
  meta: string;
  status: 'online' | 'away' | 'ingame' | 'offline';
  avatar: string;
  pending: boolean;
  outgoing?: boolean;
};

export function fetchFriends(token: string) {
  return request<{ friends: FriendApiRow[] }>('/friends', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function searchFriendUsers(token: string, q: string) {
  return request<{
    users: Array<{
      id: string;
      name: string;
      avatar: string;
      catName: string | null;
      points: number;
      status: string;
    }>;
  }>(`/friends/search?q=${encodeURIComponent(q)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function requestFriend(token: string, userId: string) {
  return request<{ ok: true }>('/friends/request', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ userId }),
  });
}

export function acceptFriend(token: string, friendshipId: number) {
  return request<{ ok: true }>('/friends/accept', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ friendshipId }),
  });
}

export function removeFriend(token: string, friendshipId: number) {
  return request<{ ok: boolean }>(`/friends/${friendshipId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export type AlbumPhoto = {
  id: string;
  url: string;
  title: string | null;
  takenAt: string | null;
  sortOrder: number;
  likeCount: number;
};

async function uploadForm<T>(path: string, token: string, form: FormData): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `请求失败 ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function uploadAvatar(token: string, file: File) {
  const form = new FormData();
  form.append('file', file, file.name);
  return uploadForm<{ user: AuthUser; url: string }>('/auth/avatar', token, form);
}

export function listAlbum(token: string) {
  return request<{ photos: AlbumPhoto[] }>('/auth/album', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function uploadAlbumPhoto(token: string, file: File, title?: string) {
  const form = new FormData();
  if (title) form.append('title', title);
  form.append('file', file, file.name);
  return uploadForm<{ photo: AlbumPhoto }>('/auth/album', token, form);
}

export function deleteAlbumPhoto(token: string, photoId: string) {
  return request<{ ok: boolean }>(`/auth/album/${photoId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function adminLogin(password: string) {
  return request<{ token: string }>('/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

export function fetchAdminMe(token: string) {
  return request<{ ok: true; role: string }>('/admin/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function createMap(token: string, body: UpsertMapRequest) {
  return request<GameMap>('/admin/maps', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

export function updateMap(token: string, id: string, body: UpsertMapRequest) {
  return request<GameMap>(`/admin/maps/${id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

export function deleteMap(token: string, id: string) {
  return request<{ ok: boolean }>(`/admin/maps/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function fetchAtlasEntries(category?: AtlasCategory) {
  const q = category ? `?category=${category}` : '';
  return request<{ entries: AtlasEntry[] }>(`/atlas${q}`, { cache: 'no-store' });
}

export function createAtlasEntry(token: string, body: UpsertAtlasEntryRequest) {
  return request<AtlasEntry>('/admin/atlas', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

export function updateAtlasEntry(token: string, id: string, body: Partial<UpsertAtlasEntryRequest>) {
  return request<AtlasEntry>(`/admin/atlas/${id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

export function deleteAtlasEntry(token: string, id: string) {
  return request<{ ok: boolean }>(`/admin/atlas/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function replaceAtlasAsset(token: string, entryId: string, slot: string, file: File) {
  const form = new FormData();
  form.append('file', file, file.name);
  return uploadForm<{ entry: AtlasEntry; cleanupFailed: number }>(
    `/admin/atlas/${entryId}/assets/${encodeURIComponent(slot)}`,
    token,
    form,
  );
}

export function activateAtlasAssetVersion(token: string, entryId: string, slot: string, url: string) {
  return request<{ entry: AtlasEntry }>(
    `/admin/atlas/${entryId}/assets/${encodeURIComponent(slot)}/current`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ url }),
    },
  );
}
