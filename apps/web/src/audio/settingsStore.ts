import { defaultTrackId } from './musicCatalog';

export const SETTINGS_KEY = 'cat_settings';
export const SETTINGS_EVENT = 'cat-settings';

export type GameSettings = {
  bgm: boolean;
  sfx: boolean;
  volume: number;
  anim: boolean;
  quality: 'low' | 'mid' | 'high';
  inviteNotify: boolean;
  eventNotify: boolean;
  homeTrackId: string;
  battleTrackId: string;
};

export const defaultSettings: GameSettings = {
  bgm: true,
  sfx: true,
  volume: 80,
  anim: true,
  quality: 'high',
  inviteNotify: true,
  eventNotify: false,
  homeTrackId: defaultTrackId('home'),
  battleTrackId: defaultTrackId('battle'),
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...defaultSettings, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { ...defaultSettings };
}

export function saveSettings(partial: Partial<GameSettings>): GameSettings {
  const next = { ...loadSettings(), ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(SETTINGS_EVENT, { detail: next }));
  return next;
}

export function subscribeSettings(listener: (s: GameSettings) => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === SETTINGS_KEY) listener(loadSettings());
  };
  const onCustom = (e: Event) => {
    listener((e as CustomEvent<GameSettings>).detail ?? loadSettings());
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(SETTINGS_EVENT, onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(SETTINGS_EVENT, onCustom);
  };
}
