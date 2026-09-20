import { memo, useEffect, useState, type MutableRefObject } from "react";
import type { CatStatus } from "@catcatcat/shared";
import animation from "./data/ai-run-animation.json";
import rawCharacter from './data/character.json';
import {CharacterSprite} from './CharacterSprite';
import {directionFromVelocity,type Character,type Direction} from './characterAnimation';
import {useAnimationClock} from './animationClock';

type CatMarkerProps = {
  x: number;
  y: number;
  angle: number;
  moving: boolean;
  mark?: number | string;
  color?: string;
  status?: CatStatus;
  playerId?: string;
  posesRef?: MutableRefObject<Map<string, { x: number; y: number; angle: number; status?: CatStatus }>>;
};

const STROKE = {
  1: "#fff7ed",
  2: "#7c2d12",
} as const;

const RUN_SHEET = "https://ziye993.cn:40014/static/share/CatCatCat/media/cats/ai-run/run-sheet.png";
const SPRITE_W = 64;
const SPRITE_H = SPRITE_W * animation.height / animation.width;
const GROUND_Y = 315;

export function CatSprite({ frame, facingLeft = false }: { frame: number; facingLeft?: boolean }) {
  return <g>
    <ellipse cx="0" cy="8" rx={SPRITE_W * 0.5} ry={SPRITE_W * 0.14} fill="rgba(56, 67, 37, .22)" />
    <g transform={`scale(${facingLeft ? -1 : 1} 1)`}>
      <svg x={-SPRITE_W/2} y={8-GROUND_Y*SPRITE_W/animation.width}
        width={SPRITE_W} height={SPRITE_H}
        viewBox={`${frame*animation.width} 0 ${animation.width} ${animation.height}`} overflow="hidden">
        <image href={RUN_SHEET} width={animation.width*animation.count} height={animation.height}/>
      </svg>
    </g>
  </g>;
}

export const CatMarker = memo(function CatMarker({
  x,
  y,
  angle,
  moving,
  mark = 1,
  color,
  status = "moving",
  playerId,
  posesRef,
}: CatMarkerProps) {
  const stroke = color ?? (mark === 2 ? STROKE[2] : STROKE[1]);
  const clock=useAnimationClock();
  const pose = playerId ? posesRef?.current.get(playerId) : undefined;
  const px = pose?.x ?? x;
  const py = pose?.y ?? y;
  const pang = pose?.angle ?? angle;
  const pstatus = pose?.status ?? status;
  const running = moving && pstatus === "moving";
  const [direction,setDirection]=useState<Direction>('E');
  const [candidate]=useState(()=>localStorage.getItem('cat-core-character-version')==='v001');
  useEffect(() => {
    if(running)setDirection(previous=>directionFromVelocity(Math.cos(pang),Math.sin(pang),previous));
  },[pang,running]);
  const facingLeft=['SW','W','NW'].includes(direction);
  const frame = running ? Math.floor(clock*animation.fps/1000)%animation.count : 1;
  const action=running?'run':pstatus==='collecting'?'eat':pstatus==='fighting'?'rob':pstatus==='playing'?'play':'idle';

  return (
    <g transform={`translate(${px} ${py})`} data-world-x={px} data-world-y={py} data-cat-id={playerId} data-cat-animation={running ? "running" : "idle"} data-frame={frame}>
      {candidate?<CharacterSprite character={rawCharacter as Character} action={action} direction={direction} time={clock}/>:<CatSprite frame={frame} facingLeft={facingLeft}/>}
      <g transform="translate(18 -29)">
        <circle r="7" fill="#f59e0b" stroke={stroke} strokeWidth="1.5" />
        <text
          y="3"
          textAnchor="middle"
          fill="#1c1917"
          fontSize="8"
          fontWeight="800"
          fontFamily="Noto Sans SC, sans-serif"
        >
          {mark}
        </text>
      </g>
      {pstatus === "collecting" ? (
        <g transform="translate(0 -48)">
          <ellipse cx="0" cy="0" rx="9" ry="5" fill="#fb923c" />
          <polygon points="8,0 14,-4 14,4" fill="#f97316" />
        </g>
      ) : null}
      {pstatus === "playing" ? (
        <text
          y="-46"
          textAnchor="middle"
          fill="#fb7185"
          fontSize="16"
          fontFamily="Noto Sans SC, sans-serif"
        >
          ♥
        </text>
      ) : null}
    </g>
  );
});
