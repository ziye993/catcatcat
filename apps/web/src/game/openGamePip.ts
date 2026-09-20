import type { CatState, RoomState, SupplyRuntime } from '@catcatcat/shared';
import { drawScene } from './drawMap';

type FrameSource = () => {
  state: Pick<RoomState, 'width' | 'height' | 'elements' | 'config' | 'routes' | 'players'>;
  cats?: CatState[];
  supplies?: SupplyRuntime[];
};

type SmoothEntry = { x: number; y: number };

let pipWindow: Window | null = null;
let pipRaf = 0;

function smoothCats(
  cats: CatState[] | undefined,
  store: Map<string, SmoothEntry>,
  dt: number
): CatState[] | undefined {
  if (!cats) return undefined;
  const ids = new Set(cats.map((c) => c.playerId));
  for (const id of store.keys()) {
    if (!ids.has(id)) store.delete(id);
  }
  const follow = 16;
  const a = 1 - Math.exp(-follow * dt);
  return cats.map((c) => {
    let s = store.get(c.playerId);
    if (!s) {
      s = { x: c.x, y: c.y };
      store.set(c.playerId, s);
    } else {
      s.x += (c.x - s.x) * a;
      s.y += (c.y - s.y) * a;
    }
    return { ...c, x: s.x, y: s.y };
  });
}

/** Open Document Picture-in-Picture with a live-updating game canvas. */
export async function openGamePip(getFrame: FrameSource): Promise<boolean> {
  const anyWin = window as Window & {
    documentPictureInPicture?: {
      requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
      window?: Window | null;
    };
  };

  if (!anyWin.documentPictureInPicture) {
    alert('当前浏览器不支持系统小窗（Document PiP），请换用 Chrome / Edge 最新版');
    return false;
  }

  if (pipWindow && !pipWindow.closed) {
    pipWindow.focus();
    return true;
  }

  const first = getFrame();
  const w = 320;
  const h = Math.round((first.state.height / first.state.width) * w) + 36;

  try {
    const pip = await anyWin.documentPictureInPicture.requestWindow({ width: w, height: h });
    pipWindow = pip;

    const style = pip.document.createElement('style');
    style.textContent =
      'html,body{margin:0;height:100%;background:#1b1b1b;color:#fff;font-family:"Noto Sans SC",sans-serif}' +
      '.bar{padding:6px 8px;font-size:12px;opacity:.85}' +
      'canvas{width:100%;height:auto;display:block;vertical-align:top}';
    pip.document.head.appendChild(style);

    const bar = pip.document.createElement('div');
    bar.className = 'bar';
    bar.textContent = '猫猫来了 · 监视中';
    pip.document.body.appendChild(bar);

    const canvas = pip.document.createElement('canvas');
    pip.document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const smooth = new Map<string, SmoothEntry>();
    let last = performance.now();

    const stop = () => {
      if (pipRaf) cancelAnimationFrame(pipRaf);
      pipRaf = 0;
      pipWindow = null;
      smooth.clear();
    };

    pip.addEventListener('pagehide', stop);

    const tick = (now: number) => {
      if (pip.closed || !ctx) {
        stop();
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const frame = getFrame();
      // Cap PiP internal resolution for huge maps
      const maxSide = 640;
      const scale = Math.min(1, maxSide / Math.max(frame.state.width, frame.state.height));
      const cw = Math.max(1, Math.round(frame.state.width * scale));
      const ch = Math.max(1, Math.round(frame.state.height * scale));
      canvas.width = cw;
      canvas.height = ch;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      drawScene(ctx, frame.state, {
        cats: smoothCats(frame.cats, smooth, dt),
        supplies: frame.supplies,
        showAllRoutes: true,
        backgroundUrl: frame.state.config.backgroundUrl,
      });
      pipRaf = requestAnimationFrame(tick);
    };
    pipRaf = requestAnimationFrame(tick);
    return true;
  } catch {
    alert('无法打开系统小窗');
    return false;
  }
}
