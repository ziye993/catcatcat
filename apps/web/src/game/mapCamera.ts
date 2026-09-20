/** Camera / viewport helpers for large maps (1 world px = 1 screen px). */

export type Cam = { x: number; y: number };

export function clampCam(
  cam: Cam,
  worldW: number,
  worldH: number,
  viewW: number,
  viewH: number
): Cam {
  const maxX = Math.max(0, worldW - viewW);
  const maxY = Math.max(0, worldH - viewH);
  return {
    x: Math.min(maxX, Math.max(0, cam.x)),
    y: Math.min(maxY, Math.max(0, cam.y)),
  };
}

export function centerCamOn(
  target: { x: number; y: number },
  worldW: number,
  worldH: number,
  viewW: number,
  viewH: number
): Cam {
  return clampCam(
    { x: target.x - viewW / 2, y: target.y - viewH / 2 },
    worldW,
    worldH,
    viewW,
    viewH
  );
}

export function panCam(
  cam: Cam,
  dx: number,
  dy: number,
  worldW: number,
  worldH: number,
  viewW: number,
  viewH: number
): Cam {
  return clampCam({ x: cam.x + dx, y: cam.y + dy }, worldW, worldH, viewW, viewH);
}

/** Screen (canvas CSS pixel) → world */
export function screenToWorld(
  sx: number,
  sy: number,
  cam: Cam,
  canvasCssW: number,
  canvasCssH: number,
  viewW: number,
  viewH: number
): { x: number; y: number } {
  return {
    x: cam.x + (sx / canvasCssW) * viewW,
    y: cam.y + (sy / canvasCssH) * viewH,
  };
}
