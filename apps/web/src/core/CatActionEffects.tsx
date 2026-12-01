import type { CatAction } from './characterAnimation';

type Props = {
  action: CatAction;
  time: number;
  width: number;
  color?: string;
  reducedMotion: boolean;
  subtle?: boolean;
};

const STAR = 'M0-4 1.2-1.2 4 0 1.2 1.2 0 4-1.2 1.2-4 0-1.2-1.2Z';
const PAW = 'M-5 2C-7 0-4-4-2-3C0-5 2-5 4-2C8 1 6 5 2 4C0 3-3 5-5 2ZM-6-5a2 2 0 1 0 0-.1ZM-1-8a2 2 0 1 0 0-.1ZM4-7a2 2 0 1 0 0-.1Z';

/** Small, finite effects anchored to the cat. No textures or independent timers. */
export function CatActionEffects({ action, time, width, color = '#efc574', reducedMotion, subtle = false }: Props) {
  if (reducedMotion || !Number.isFinite(time) || time < 0) return null;
  const duration = action === 'Collect' ? 1450 : action === 'Finish' ? 1700 : 950;
  const celebration = action === 'Victory';
  if (!celebration && time > duration) return null;
  const progress = celebration ? time % 3000 / 3000 : Math.min(1, time / duration);
  const fade = Math.sin(progress * Math.PI);
  const scale = width / 80;
  const count = subtle ? 3 : 5;
  let effect;

  if (action === 'Collect') {
    if (progress < .24) return null;
    const p = (progress - .24) / .76;
    effect = <>
      <g transform={`translate(${28 - p * 30} ${-35 - Math.sin(p * Math.PI) * 17}) rotate(${-22 + p * 42})`}
        opacity={Math.min(1, p * 7) * (1 - Math.max(0, p - .65) / .35)}>
        <path d="M-8 0C-4-7 3-7 7 0C3 7-4 7-8 0ZM6 0 13-5V5Z" fill="#e8ad59" stroke="#fff0c7" strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="-3.6" cy="-1.3" r="1" fill="#79552d" />
      </g>
      {[0, 1, 2].slice(0, subtle ? 2 : 3).map((i) => <path key={i} d={STAR}
        transform={`translate(${12 + i * 7 - p * 15} ${-30 - i * 6 - p * 7}) scale(${.45 + .2 * Math.sin(p * Math.PI)})`}
        fill="#ffdb85" opacity={Math.sin(p * Math.PI)} />)}
    </>;
  } else if (action === 'Rob') {
    effect = <>
      <path d={`M${-24 + progress * 5} -20Q0 ${-56 + progress * 12} ${26 - progress * 8} -22`}
        fill="none" stroke="#f3d8aa" strokeWidth={3 - progress} strokeLinecap="round" opacity={fade * .9} />
      <path d={PAW} transform={`translate(${21 - progress * 38} ${-26 - Math.sin(progress * Math.PI) * 13}) rotate(${-20 + progress * 45})`}
        fill="#d68c66" stroke="#fff4dd" strokeWidth="1.2" opacity={fade} />
      {Array.from({ length: count }, (_, i) => <ellipse key={i} cx={(i - (count - 1) / 2) * (5 + progress * 8)}
        cy={-3 - Math.sin(progress * Math.PI) * (i % 2 ? 5 : 8)} rx={3 + progress * 3} ry={2 + progress * 2}
        fill="#e6d4b9" opacity={fade * .7} />)}
    </>;
  } else if (action === 'Hit' || action === 'Bump') {
    effect = <>
      <path d="M-13-48Q0-53 13-48" fill="none" stroke="#e6b586" strokeWidth="1.5" opacity={fade * .6} />
      {[0, 1, 2].map((i) => <path key={i} d={STAR}
        transform={`translate(${Math.cos(progress * Math.PI * 1.7 + i * 2.1) * 14} ${-49 + Math.sin(progress * Math.PI * 1.7 + i * 2.1) * 5}) rotate(${progress * 70}) scale(.75)`}
        fill={i === 1 ? '#f2ba8e' : '#ffdf8c'} stroke="#fff6df" strokeWidth=".8" opacity={fade} />)}
    </>;
  } else if (action === 'Boost') {
    effect = <g fill="none" strokeLinecap="round" opacity={fade * .8}>
      {[0, 1, 2].map((i) => <path key={i} d={`M${-22 - progress * 8} ${-9 - i * 7}h${-8 - i * 3 - progress * 9}`}
        stroke={i === 1 ? '#fff5d5' : '#94cabc'} strokeWidth={i === 1 ? 2.7 : 1.7} />)}
      <path d={`M${15 - progress * 5} 1q-10 ${6 + progress * 2}-22 1`} stroke="#cce9d2" strokeWidth="2" />
    </g>;
  } else if (action === 'Victory' || action === 'Finish') {
    effect = Array.from({ length: count }, (_, i) => {
      const angle = -.9 * Math.PI + i * (.8 * Math.PI / (count - 1));
      const drift = celebration ? Math.sin(progress * Math.PI * 2 + i) * 3 : progress * 15;
      const x = Math.cos(angle) * (27 + drift);
      const y = -22 + Math.sin(angle) * (31 + drift);
      return <path key={i} d={STAR} transform={`translate(${x} ${y}) rotate(${i * 24}) scale(${.5 + Math.sin((progress + i * .14) * Math.PI) ** 2 * .45})`}
        fill={i % 2 ? '#e7b982' : color} stroke="#fff8e2" strokeWidth=".9" opacity={celebration ? .38 + Math.sin((progress + i * .2) * Math.PI) ** 2 * .35 : fade * .85} />;
    });
  } else {
    return null;
  }

  return <g transform={`scale(${scale})`} data-cat-effect={action} pointerEvents="none" aria-hidden>{effect}</g>;
}
