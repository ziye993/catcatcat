import {useSyncExternalStore} from 'react';
let now=0,request=0;
const listeners=new Set<()=>void>();
function tick(time:number){now=time;listeners.forEach(f=>f());if(listeners.size)request=requestAnimationFrame(tick);}
function subscribe(listener:()=>void){
  listeners.add(listener);
  if(listeners.size===1)request=requestAnimationFrame(tick);
  return ()=>{listeners.delete(listener);if(!listeners.size)cancelAnimationFrame(request);};
}
export function useAnimationClock(){return useSyncExternalStore(subscribe,()=>now,()=>0);}
