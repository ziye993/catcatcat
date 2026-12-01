import { useSyncExternalStore } from 'react';
let now = 0, request = 0, lastPaint = 0, previous = 0, elapsed = 0;
const listeners = new Set<() => void>();
function resetElapsed() { previous = 0; elapsed = 0; }
function tick(time: number) {
  if (document.hidden) { previous = 0; elapsed = 0; }
  else {
    if (previous) elapsed += Math.min(100, time - previous);
    previous = time;
  }
  // All actors share one 30 Hz clock; browser paint and world movement can remain 60 Hz.
  if (!document.hidden && time - lastPaint >= 1000 / 30 - .5) {
    now += elapsed; elapsed = 0; lastPaint = time; listeners.forEach(listener => listener());
  }
  if (listeners.size) request = requestAnimationFrame(tick);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) { resetElapsed(); document.addEventListener('visibilitychange', resetElapsed); request = requestAnimationFrame(tick); }
  return () => { listeners.delete(listener); if (!listeners.size) { cancelAnimationFrame(request); document.removeEventListener('visibilitychange', resetElapsed); } };
}
export function useAnimationClock() { return useSyncExternalStore(subscribe, () => now, () => 0); }
const reducedQuery = () => typeof window === 'undefined' ? undefined : window.matchMedia('(prefers-reduced-motion: reduce)');
function subscribeMotion(listener: () => void) {
  const query = reducedQuery(); query?.addEventListener('change', listener);
  return () => query?.removeEventListener('change', listener);
}
export function useReducedMotion() { return useSyncExternalStore(subscribeMotion, () => reducedQuery()?.matches ?? false, () => false); }
