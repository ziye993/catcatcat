export const DIRECTIONS = ['E','SE','S','SW','W','NW','N','NE'] as const;
export type Direction = typeof DIRECTIONS[number];
export type Frame = {texture:number;rect:{x:number;y:number;w:number;h:number};trimOffset:{x:number;y:number};durationMs:number};
export type DirectionClip = {frames:Frame[];mirrorOf?:never}|{mirrorOf:Direction;frames?:never};
export type Character = {schemaVersion:number;assetId:string;version:string;logicalSize:{width:number;height:number};pivot:{x:number;y:number};displayWidth:number;shadow:{rx:number;ry:number;y:number};textures:{src:string;width:number;height:number}[];clips:Record<string,{loop:boolean;directions:Partial<Record<Direction,DirectionClip>>}>};

export function directionFromVelocity(vx:number,vy:number,previous:Direction='E'):Direction {
  if(Math.hypot(vx,vy)<0.01)return previous;
  const angle=Math.atan2(vy,vx),old=DIRECTIONS.indexOf(previous)*Math.PI/4;
  const delta=Math.atan2(Math.sin(angle-old),Math.cos(angle-old));
  if(Math.abs(delta)<=Math.PI/8+Math.PI/60)return previous;
  return DIRECTIONS[(Math.round(angle/(Math.PI/4))+8)%8];
}

export function validateCharacter(c:Character) {
  const errors:string[]=[],warnings:string[]=[];
  const positive=(n:number)=>Number.isFinite(n)&&n>0;
  if(c.schemaVersion!==1)errors.push('Unsupported schemaVersion');
  if(!positive(c.logicalSize.width)||!positive(c.logicalSize.height)||!positive(c.displayWidth))errors.push('Invalid logical size/display width');
  if(!Number.isFinite(c.pivot.x)||!Number.isFinite(c.pivot.y)||c.pivot.x<0||c.pivot.y<0||c.pivot.x>c.logicalSize.width||c.pivot.y>c.logicalSize.height)errors.push('Invalid pivot');
  for(const action of ['idle','run','eat','rob','arrive','play']) {
    if(!c.clips[action])warnings.push(`缺少动作 ${action}`);
  }
  for(const [action,clip] of Object.entries(c.clips)) for(const dir of DIRECTIONS) {
    let entry=clip.directions[dir];
    if(!entry){warnings.push(`${action} 缺少方向 ${dir}`);continue;}
    const seen=new Set<string>([dir]);
    while(entry?.mirrorOf) {
      if(seen.has(entry.mirrorOf)){errors.push(`${action}/${dir}: mirror cycle`);entry=undefined;break;}
      seen.add(entry.mirrorOf);entry=clip.directions[entry.mirrorOf];
      if(!entry)errors.push(`${action}/${dir}: missing mirror reference`);
    }
    if(!entry)continue;
    if(!entry.frames?.length){errors.push(`${action}/${dir}: empty frames`);continue;}
    entry.frames.forEach((f,i)=>{
      const t=c.textures[f.texture],r=f.rect,o=f.trimOffset;
      if(!positive(f.durationMs)||!positive(r.w)||!positive(r.h)||![r.x,r.y,o.x,o.y].every(Number.isFinite)||r.x<0||r.y<0||o.x<0||o.y<0||!t||r.x+r.w>t.width||r.y+r.h>t.height||o.x+r.w>c.logicalSize.width||o.y+r.h>c.logicalSize.height)errors.push(`${action}/${dir}/${i}: invalid frame`);
    });
  }
  return {errors,warnings};
}

export function sampleCharacter(c:Character,action:string,direction:Direction,elapsed:number) {
  const missingAction=!c.clips[action];
  const clip=c.clips[action]??c.clips.idle;
  if(!clip)throw new Error('Character has no idle fallback');
  let resolved=direction;
  if(!clip.directions[resolved]) {
    const origin=DIRECTIONS.indexOf(direction);
    const candidates=DIRECTIONS.filter(d=>clip.directions[d]);
    candidates.sort((a,b)=>{
      const distance=(d:Direction)=>Math.min((DIRECTIONS.indexOf(d)-origin+8)%8,(origin-DIRECTIONS.indexOf(d)+8)%8);
      return distance(a)-distance(b);
    });
    if(!candidates.length)throw new Error('Empty clip');
    resolved=candidates[0];
  }
  let entry=clip.directions[resolved]!,mirror=false;
  const seen=new Set<Direction>();
  while(entry.mirrorOf) {
    if(seen.has(entry.mirrorOf))throw new Error('Mirror cycle');
    seen.add(entry.mirrorOf);mirror=!mirror;
    entry=clip.directions[entry.mirrorOf]!;
    if(!entry)throw new Error('Missing mirror reference');
  }
  const frames=entry.frames!;
  const duration=frames.reduce((n,f)=>n+f.durationMs,0);
  const done=!clip.loop&&elapsed>=duration;
  let time=clip.loop?Math.max(0,elapsed)%duration:Math.min(Math.max(0,elapsed),duration-.001),index=0;
  while(index<frames.length-1&&time>=frames[index].durationMs)time-=frames[index++].durationMs;
  return {frame:frames[index],index,mirror,duration,done,resolved,missing:missingAction||resolved!==direction};
}
