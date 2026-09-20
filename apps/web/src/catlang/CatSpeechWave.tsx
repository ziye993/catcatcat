import { useMemo } from 'react';
import type { CatEmotion, WaveComponent } from './types';
import { sampleWaves, toSmoothPath, wavesWidth } from './wavePath';

const EMOTION_STROKE: Record<CatEmotion, string> = {
  neutral: '#c97b63',
  happy: '#e39b3a',
  angry: '#d45d4c',
  sad: '#6b8cae',
  afraid: '#8d74b8',
  question: '#4f9d8c',
};

export function CatSpeechWave({
  waves,
  emotion = 'neutral',
  height = 52,
  delay = 0,
  playKey = 0,
  reducedMotion = false,
}: {
  waves: WaveComponent[];
  emotion?: CatEmotion;
  height?: number;
  delay?: number;
  playKey?: number;
  reducedMotion?: boolean;
}) {
  const width = wavesWidth(waves);
  const duration = Math.max(...waves.map((wave) => wave.duration), 0.7);
  const path = useMemo(() => toSmoothPath(sampleWaves(waves, width, height)), [waves, width, height]);

  return (
    <svg
      className="catlang-wave"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-label="猫语波形"
    >
      <path
        key={playKey}
        d={path}
        fill="none"
        stroke={EMOTION_STROKE[emotion]}
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        pathLength={1}
        style={{
          strokeDasharray: 1,
          strokeDashoffset: reducedMotion ? 0 : 1,
          animation: reducedMotion ? 'none' : `catlang-reveal ${duration}s ease-out ${delay}s forwards`,
        }}
      />
    </svg>
  );
}
