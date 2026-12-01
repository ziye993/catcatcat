import { memo, useRef, type MutableRefObject } from 'react';
import type { CatStatus } from '@catcatcat/shared';
import { CharacterSprite } from './CharacterSprite';
import { CatActionEffects } from './CatActionEffects';
import { actionForStatus, directionFromVelocity, sampleCharacter, type CatAction, type Direction } from './characterAnimation';
import { useAnimationClock, useReducedMotion } from './animationClock';
import { useCatCharacter } from './catAssets';

export type CatPose = { x: number; y: number; angle: number; status?: CatStatus; fish?: number; speedBoostPercent?: number };
type CatMarkerProps = {
  x: number; y: number; angle: number; moving: boolean;
  mark?: number | string; color?: string; status?: CatStatus; playerId?: string;
  heroId?: string | null; nickname?: string; isSelf?: boolean; crowded?: boolean; animated?: boolean;
  fish?: number; speedBoostPercent?: number; cameraAngle?: number;
  posesRef?: MutableRefObject<Map<string, CatPose>>;
};
export const CatMarker = memo(function CatMarker({ x, y, angle, moving, mark = 1, color = '#eead63', status = 'moving', playerId, heroId, nickname, isSelf = false, crowded = false, animated = true, fish = 0, speedBoostPercent = 0, cameraAngle = -Math.PI / 2, posesRef }: CatMarkerProps) {
  const clock = useAnimationClock(), reduced = useReducedMotion() || !animated;
  const { character } = useCatCharacter(heroId);
  const pose = playerId ? posesRef?.current.get(playerId) : undefined;
  const px = pose?.x ?? x, py = pose?.y ?? y, pang = pose?.angle ?? angle;
  const pstatus = pose?.status ?? status, currentFish = pose?.fish ?? fish, boost = pose?.speedBoostPercent ?? speedBoostPercent;
  const directionRef = useRef<Direction>('SE');
  const screenAngle = pang + cameraAngle + Math.PI / 2;
  directionRef.current = directionFromVelocity(Math.cos(screenAngle), Math.sin(screenAngle), directionRef.current);
  const direction = directionRef.current;
  const desired = actionForStatus(pstatus, moving);
  const animation = useRef<{ action: CatAction; started: number; status: CatStatus; fish: number; boost: number; character: string }>({ action: desired, started: clock, status: pstatus, fish: currentFish, boost, character: character.assetId });
  const a = animation.current;
  let action = a.action;
  if (a.status !== pstatus || a.character !== character.assetId || (pstatus === 'moving' && !['Boost', 'Hit'].includes(action) && action !== desired)) action = desired;
  // A server snapshot can enter fighting and remove fish in the same update.
  if (pstatus === 'fighting' && a.character === character.assetId && currentFish < a.fish) action = 'Hit';
  if (pstatus === 'moving' && boost > a.boost) action = 'Boost';
  if (action !== a.action || a.character !== character.assetId) { a.action = action; a.started = clock; }
  let elapsed = clock - a.started;
  if (sampleCharacter(character, action, direction, elapsed).done) {
    const next = action === 'Finish' ? 'Victory' : action === 'Boost' || action === 'Hit' ? desired : action;
    if (next !== action) { action = next; a.action = next; a.started = clock; elapsed = 0; }
  }
  a.status = pstatus; a.fish = currentFish; a.boost = boost; a.character = character.assetId;
  const width = character.displayWidth, top = -character.pivot.y * width / character.logicalSize.width;
  const eventActive = pstatus !== 'moving' && pstatus !== 'finished';
  const labelVisible = isSelf || !crowded || eventActive;
  // Distant competitors use 12 fps sampling, with a stable phase per player.
  const sampledTime = isSelf || eventActive ? elapsed : Math.floor(elapsed / (1000 / 12)) * (1000 / 12);
  return <g data-world-x={px} data-world-y={py} data-world-angle={pang} data-cat-id={playerId} data-cat-hero={heroId ?? 'orange'} data-cat-self={isSelf} data-cat-width={width} data-cat-action={action} data-direction={direction} aria-label={`${nickname ?? `猫咪${mark}`} ${isSelf ? '（你）' : ''}`}>
    {isSelf && <g data-cat-identity>
      <ellipse rx={width * .34} ry={width * .105} fill={color} fillOpacity=".18" stroke="#fff7dc" strokeWidth="3.5"/>
      <ellipse rx={width * .34} ry={width * .105} fill="none" stroke={color} strokeWidth="1.6"/>
      <path d={`M -4 ${top - 15} L 0 ${top - 10} L 4 ${top - 15}`} fill={color} stroke="#fff7dc" strokeWidth="1.3" strokeLinejoin="round"/>
    </g>}
    <g data-cat-sprite><CharacterSprite character={character} action={action} direction={direction} time={sampledTime} reducedMotion={reduced} selfColor={isSelf ? color : undefined}/>{(isSelf || !crowded || Number(mark) <= 8) && <CatActionEffects action={action} time={sampledTime} width={width} color={color} reducedMotion={reduced} subtle={!isSelf}/>}</g>
    {labelVisible && <g transform={`translate(0 ${top - (isSelf ? 24 : 9)})`} opacity={isSelf ? 1 : crowded ? .85 : .8}>
      <rect x={isSelf ? -27 : -8} y="-7" width={isSelf ? 54 : 16} height="14" rx="7" fill={isSelf ? '#473a35' : '#fff4de'} stroke={isSelf ? '#fff5df' : color} strokeWidth="1.3"/>
      <text y="3" textAnchor="middle" fill={isSelf ? '#fff8e8' : '#4d3a32'} fontSize="8" fontWeight="800" fontFamily="Noto Sans SC, sans-serif">{isSelf ? `${mark} · 你` : mark}</text>
    </g>}
    {pstatus === 'collecting' && <g transform={`translate(${width * .34} ${top + 15})`}>
      <circle r="10" fill="#fff4d7" stroke="#deb267" strokeWidth="1"/>
      <ellipse cx="-1" rx="5" ry="2.9" fill="#cf8751"/><path d="M3 0 7-3V3Z" fill="#cf8751"/><circle cx="-3" cy="-.6" r=".65" fill="#fff7e3"/>
    </g>}
    {pstatus === 'playing' && <path transform={`translate(${width * .33} ${top + 9}) scale(.6)`} d="M0 8C-18-3-5-15 0-7C5-15 18-3 0 8Z" fill="#ef93a6" stroke="#fff4e8" strokeWidth="2"/>}
    {pstatus === 'fighting' && <g transform={`translate(${width * .34} ${top + 12})`} fill="#dd9972" stroke="#fff2df" strokeWidth="1"><ellipse cy="3" rx="5" ry="4"/><circle cx="-5" cy="-3" r="2.2"/><circle cy="-5" r="2.2"/><circle cx="5" cy="-3" r="2.2"/></g>}
  </g>;
});
