/** Map pixels → Three.js world (X right, Y up, Z south). */
export const PX_TO_WORLD = 0.1;

export function mapToWorld(
  x: number,
  y: number,
  mapW: number,
  mapH: number,
): { x: number; z: number } {
  return {
    x: (x - mapW / 2) * PX_TO_WORLD,
    z: (y - mapH / 2) * PX_TO_WORLD,
  };
}

export function mapSizeToWorld(mapW: number, mapH: number) {
  return { w: mapW * PX_TO_WORLD, h: mapH * PX_TO_WORLD };
}
