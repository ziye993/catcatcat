export type AuthUser = {
  id: string;
  email: string;
  nickname: string;
  avatarUrl: string | null;
  loginType: 'email';
};

const LOGGED_IN_KEY = 'cat_logged_in';
const TOKEN_KEY = 'cat_token';
const USER_KEY = 'cat_user';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getAuthUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function isLoggedIn(): boolean {
  return localStorage.getItem(LOGGED_IN_KEY) === '1' && Boolean(getAuthToken());
}

export function persistAuthSession(token: string, user: AuthUser) {
  localStorage.setItem(LOGGED_IN_KEY, '1');
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  if (user.nickname) localStorage.setItem('cat_nick', user.nickname);
}

/** Demo / QR login (no backend account) */
export function persistDemoSession(nickname = '小喵') {
  localStorage.setItem(LOGGED_IN_KEY, '1');
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.setItem('cat_nick', nickname);
}

export function clearAuthSession() {
  localStorage.removeItem(LOGGED_IN_KEY);
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
