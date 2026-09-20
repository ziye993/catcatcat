import type { WaveComponent, WaveShape } from './types';

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function evalShape(shape: WaveShape, t: number, amplitude: number, frequency: number, phase: number): number {
  const x = clamp(t, 0, 1);
  const dens = Math.max(0.7, frequency);
  const wobble = amplitude * 0.16 * Math.sin(x * Math.PI * 2 * dens * 0.55 + phase);
  switch (shape) {
    case 'rise':
      return amplitude * Math.sin(x * Math.PI - Math.PI / 2) + wobble * 0.45;
    case 'fall':
      return amplitude * Math.cos(x * Math.PI) + wobble * 0.45;
    case 'peak':
      return amplitude * Math.sin(x * Math.PI) + wobble * 0.4;
    case 'trough':
      return -amplitude * Math.sin(x * Math.PI) + wobble * 0.4;
    case 'doublePeak':
      return amplitude * (Math.pow(Math.sin(x * Math.PI * 2), 2) * 1.55 - 0.28) + wobble * 0.25;
    case 'endRise':
      return amplitude * Math.sin(x * Math.PI * 0.72) + x * amplitude * 0.58 + wobble * 0.2;
    case 'decay':
      return amplitude * (1 - x * 0.88) * Math.sin(x * Math.PI * 1.55 + phase * 0.1) + wobble * 0.2;
    default:
      return amplitude * Math.sin(Math.PI * 2 * dens * x + phase);
  }
}

export function evalWave(wave: WaveComponent, t: number): number {
  const shaped = evalShape(wave.shape, t, wave.amplitude, wave.frequency, wave.phase);
  const mix =
    wave.type === 'sin'
      ? Math.sin(Math.PI * 2 * wave.frequency * 0.35 * t + wave.phase)
      : Math.cos(Math.PI * 2 * wave.frequency * 0.35 * t + wave.phase);
  return wave.baseline * 0.45 + shaped + wave.amplitude * 0.1 * mix;
}

export function sampleWaves(waves: WaveComponent[], width: number, height: number): { x: number; y: number }[] {
  const total = Math.max(...waves.map((wave) => wave.duration), 1);
  const count = Math.max(72, Math.round(total * 96));
  const pts: { x: number; y: number }[] = [];

  for (let i = 0; i < count; i++) {
    const u = i / (count - 1);
    let value = 0;
    waves.forEach((wave, index) => {
      if (index === 0) {
        value += evalWave(wave, u);
        return;
      }
      const overlay =
        wave.type === 'sin'
          ? Math.sin(Math.PI * 2 * wave.frequency * u + wave.phase)
          : Math.cos(Math.PI * 2 * wave.frequency * u + wave.phase);
      value += wave.amplitude * overlay;
    });
    pts.push({
      x: u * width,
      y: height / 2 - value * (height * 0.4),
    });
  }
  return pts;
}

export function toSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length < 2) return '';
  const fmt = (n: number) => n.toFixed(2);
  let d = `M ${fmt(points[0].x)} ${fmt(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? 0 : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(p2.x)} ${fmt(p2.y)}`;
  }
  return d;
}

export function wavesWidth(waves: WaveComponent[]): number {
  const duration = Math.max(...waves.map((wave) => wave.duration), 0.7);
  return Math.round(Math.max(110, duration * 128));
}
