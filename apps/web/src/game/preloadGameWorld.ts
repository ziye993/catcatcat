/** Prefetch Babylon town engine while the load-game UI is up. */
export async function preloadGameWorld(onProgress: (pct: number) => void): Promise<void> {
  const report = (n: number) => onProgress(Math.max(0, Math.min(100, Math.round(n))));
  report(8);
  await import('@babylonjs/core/Engines/engine');
  report(32);
  await import('canvg');
  report(52);
  await import('../core/townScene');
  report(78);
  await import('../core/TownMapArt');
  report(100);
}
