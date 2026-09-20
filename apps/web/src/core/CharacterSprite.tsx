import {useState} from 'react';
import type {Character,Direction} from './characterAnimation';
import {sampleCharacter} from './characterAnimation';
export function CharacterSprite({character,action='idle',direction='E',time=0,debug=false}:{character:Character;action?:string;direction?:Direction;time?:number;debug?:boolean}) {
  const sample=sampleCharacter(character,action,direction,time),f=sample.frame,t=character.textures[f.texture];
  const [failed,setFailed]=useState<string[]>([]);
  const scale=character.displayWidth/character.logicalSize.width;
  return <g data-direction={direction} data-resolved-direction={sample.resolved} data-missing={sample.missing} data-frame={sample.index}>
    <ellipse cy={character.shadow.y} rx={character.displayWidth * 0.5} ry={character.displayWidth * 0.14} fill="#354329" opacity=".22"/>
    <g transform={`scale(${sample.mirror?-scale:scale} ${scale})`}>
      {failed.includes(t.src)?<text x="0" y="-80" textAnchor="middle" fontSize="100">🐈</text>:<svg x={f.trimOffset.x-character.pivot.x} y={f.trimOffset.y-character.pivot.y} width={f.rect.w} height={f.rect.h} viewBox={`${f.rect.x} ${f.rect.y} ${f.rect.w} ${f.rect.h}`} overflow="hidden">
        <image href={t.src} width={t.width} height={t.height} onError={()=>{console.error(`Character texture failed: ${t.src}`);setFailed(v=>v.includes(t.src)?v:[...v,t.src]);}}/>
      </svg>}
      {debug&&<><rect x={-character.pivot.x} y={-character.pivot.y} width={character.logicalSize.width} height={character.logicalSize.height} fill="none" stroke="#ec4899" strokeWidth="3"/><rect x={f.trimOffset.x-character.pivot.x} y={f.trimOffset.y-character.pivot.y} width={f.rect.w} height={f.rect.h} fill="none" stroke="#38bdf8" strokeWidth="2"/><path d="M-25 0H25 M0-25V25" stroke="#e11d48" strokeWidth="4"/></>}
    </g>
  </g>;
}
