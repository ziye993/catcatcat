import { useEffect, useId, useRef, useState } from 'react';
import type { Character, Direction } from './characterAnimation';
import { sampleCharacter } from './characterAnimation';

export function CharacterSprite({ character, action = 'Idle', direction = 'E', time = 0, debug = false, reducedMotion = false, showShadow = true, selfColor, onComplete }: {
  character: Character; action?: string; direction?: Direction; time?: number; debug?: boolean;
  reducedMotion?: boolean; showShadow?: boolean; selfColor?: string; onComplete?: () => void;
}) {
  const sample = sampleCharacter(character, action, direction, reducedMotion ? 0 : time);
  const f = sample.frame, texture = character.textures[f.texture];
  const [failed, setFailed] = useState<string[]>([]);
  const shadowId = useId().replace(/:/g, '');
  const completed = useRef('');
  const completionKey = `${character.assetId}:${action}`;
  useEffect(() => {
    // A refreshed manifest may reuse the same immutable texture URLs. Retry them
    // once on that explicit refresh or network recovery, never on animation ticks.
    const retryImages = () => setFailed(previous => previous.length ? [] : previous);
    retryImages();
    window.addEventListener('online', retryImages);
    return () => window.removeEventListener('online', retryImages);
  }, [character]);
  useEffect(() => {
    if (!sample.done) { completed.current = ''; return; }
    if (completed.current !== completionKey) { completed.current = completionKey; onComplete?.(); }
  }, [sample.done, completionKey, onComplete]);
  const scale = character.displayWidth / character.logicalSize.width;
  const lift = reducedMotion ? 0 : Math.max(0, f.lift ?? 0) * scale;
  const sourceFailed = failed.includes(texture.src);
  const fallback = [character.fallbackSrc, character.silhouetteSrc].find(src => src && !failed.includes(src));
  const fail = (src: string) => setFailed(previous => previous.includes(src) ? previous : [...previous, src]);
  return <g data-direction={direction} data-resolved-direction={sample.resolved} data-missing={sample.missing} data-frame={sample.index} data-character-id={character.assetId} data-action={action} data-asset-fallback={sourceFailed || undefined}>
    {showShadow && <>
      <defs><radialGradient id={shadowId}><stop offset="0" stopColor="#3d353a" stopOpacity=".36"/><stop offset=".58" stopColor="#3d353a" stopOpacity=".17"/><stop offset="1" stopColor="#3d353a" stopOpacity="0"/></radialGradient></defs>
      <ellipse cy={character.shadow.y} rx={character.shadow.rx * (1 - Math.min(.35, lift / 60))} ry={character.shadow.ry * (1 - Math.min(.35, lift / 60))} fill={`url(#${shadowId})`} opacity={1 - Math.min(.45, lift / 45)} />
    </>}
    <g transform={`translate(0 ${-lift}) scale(${sample.mirror ? -scale : scale} ${scale})`} style={selfColor ? { filter: `drop-shadow(0 0 2px ${selfColor}) drop-shadow(0 0 1px #fff9de)` } : undefined}>
      {sourceFailed ? (fallback ? <image href={fallback} x={-character.pivot.x} y={-character.pivot.y} width={character.logicalSize.width} height={character.logicalSize.height} preserveAspectRatio="xMidYMid meet" onError={() => fail(fallback)}/> : null) : <svg x={f.trimOffset.x - character.pivot.x} y={f.trimOffset.y - character.pivot.y} width={f.rect.w} height={f.rect.h} viewBox={`${f.rect.x} ${f.rect.y} ${f.rect.w} ${f.rect.h}`} overflow="hidden">
        <image href={texture.src} width={texture.width} height={texture.height} onError={() => fail(texture.src)}/>
      </svg>}
      {debug && <><rect x={-character.pivot.x} y={-character.pivot.y} width={character.logicalSize.width} height={character.logicalSize.height} fill="none" stroke="#ec4899" strokeWidth="3"/><rect x={f.trimOffset.x - character.pivot.x} y={f.trimOffset.y - character.pivot.y} width={f.rect.w} height={f.rect.h} fill="none" stroke="#38bdf8" strokeWidth="2"/><path d="M-25 0H25 M0-25V25" stroke="#e11d48" strokeWidth="4"/></>}
    </g>
  </g>;
}
