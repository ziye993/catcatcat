import { useCallback, useRef } from 'react';
import type { Cam } from './mapCamera';
import { clampCam } from './mapCamera';
import styles from './Minimap.module.css';

type Props = {
  worldW: number;
  worldH: number;
  viewW: number;
  viewH: number;
  cam: Cam;
  onCamChange: (cam: Cam) => void;
  /** Optional dots: cats / spawns */
  markers?: { x: number; y: number; color: string }[];
  myMarker?: { x: number; y: number; color: string } | null;
};

const MINI_W = 148;

export function Minimap({
  worldW,
  worldH,
  viewW,
  viewH,
  cam,
  onCamChange,
  markers = [],
  myMarker,
}: Props) {
  const drag = useRef(false);
  const scale = MINI_W / worldW;
  const miniH = Math.max(72, worldH * scale);

  const jump = useCallback(
    (clientX: number, clientY: number, el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      const mx = ((clientX - rect.left) / rect.width) * worldW;
      const my = ((clientY - rect.top) / rect.height) * worldH;
      onCamChange(clampCam({ x: mx - viewW / 2, y: my - viewH / 2 }, worldW, worldH, viewW, viewH));
    },
    [worldW, worldH, viewW, viewH, onCamChange]
  );

  if (worldW <= viewW && worldH <= viewH) return null;

  const vx = cam.x * scale;
  const vy = cam.y * scale;
  const vw = viewW * scale;
  const vh = viewH * scale;

  return (
    <div
      className={styles.root}
      style={{ width: MINI_W, height: miniH }}
      onPointerDown={(e) => {
        drag.current = true;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        jump(e.clientX, e.clientY, e.currentTarget);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        jump(e.clientX, e.clientY, e.currentTarget);
      }}
      onPointerUp={() => {
        drag.current = false;
      }}
      title="小地图 · 拖动切换视角"
    >
      <div className={styles.bg} />
      {markers.map((m, i) => (
        <span
          key={i}
          className={styles.dot}
          style={{
            left: m.x * scale,
            top: m.y * scale,
            background: m.color,
          }}
        />
      ))}
      {myMarker && (
        <span
          className={styles.me}
          style={{
            left: myMarker.x * scale,
            top: myMarker.y * scale,
            background: myMarker.color,
          }}
        />
      )}
      <div className={styles.view} style={{ left: vx, top: vy, width: vw, height: vh }} />
    </div>
  );
}
