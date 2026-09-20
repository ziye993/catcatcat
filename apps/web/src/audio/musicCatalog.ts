export type MusicChannel = 'home' | 'battle';

export type MusicTrack = {
  id: string;
  title: string;
  desc: string;
  duration: string;
  /** Absolute public URL under https://ziye993.cn:40014/static/share/CatCatCat/media/music/bgm/... */
  src: string;
};

function trackUrl(folder: MusicChannel, file: string): string {
  const dir = folder === 'home' ? 'home' : 'pvp';
  return `https://ziye993.cn:40014/static/share/CatCatCat/media/music/bgm/${dir}/${encodeURIComponent(file)}`;
}

/** Lobby / home BGM stored in the remote media library. */
export const HOME_TRACKS: MusicTrack[] = [
  {
    id: 'home-paw-1',
    title: '子猫の肉球ステップ 1',
    desc: '轻快的肉球脚步节奏',
    duration: '—',
    src: trackUrl('home', '子猫の肉球ステップ_1.mp3'),
  },
  {
    id: 'home-paw-2',
    title: '子猫の肉球ステップ 2',
    desc: '活泼跳跃的田园曲调',
    duration: '—',
    src: trackUrl('home', '子猫の肉球ステップ _2.mp3'),
  },
  {
    id: 'home-cloud-1',
    title: '猫咪的云上小憩 1',
    desc: '慵懒治愈的云端旋律',
    duration: '—',
    src: trackUrl('home', '猫咪的云上小憩_1.mp3'),
  },
  {
    id: 'home-cloud-2',
    title: '猫咪的云上小憩 2',
    desc: '温柔放松的午后时光',
    duration: '—',
    src: trackUrl('home', '猫咪的云上小憩_2.mp3'),
  },
  {
    id: 'home-cloud-3',
    title: '猫咪的云上小憩 3',
    desc: '梦幻飘渺的夜色BGM',
    duration: '—',
    src: trackUrl('home', '猫咪的云上小憩_3.mp3'),
  },
];

/** Battle / room BGM stored in the remote media library. */
export const BATTLE_TRACKS: MusicTrack[] = [
  {
    id: 'battle-paw-1',
    title: '子猫の肉球ステップ 1',
    desc: '对战节奏 · 肉球加速',
    duration: '—',
    src: trackUrl('battle', '子猫の肉球ステップ_1.mp3'),
  },
  {
    id: 'battle-paw-2',
    title: '子猫の肉球ステップ 2',
    desc: '对战节奏 · 激昂跳跃',
    duration: '—',
    src: trackUrl('battle', '子猫の肉球ステップ _2.mp3'),
  },
];

export function tracksFor(channel: MusicChannel): MusicTrack[] {
  return channel === 'home' ? HOME_TRACKS : BATTLE_TRACKS;
}

export function findTrack(channel: MusicChannel, id: string): MusicTrack | undefined {
  return tracksFor(channel).find((t) => t.id === id);
}

export function defaultTrackId(channel: MusicChannel): string {
  return tracksFor(channel)[0]!.id;
}
