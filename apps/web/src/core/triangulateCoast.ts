import type { Point } from './mapData';

/** Ear clipping supports bays and other concave, non-self-intersecting coastlines. */
export function triangulateCoast(points: Point[]) {
  const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const area=points.reduce((sum,a,i)=>{const b=points[(i+1)%points.length];return sum+a.x*b.y-b.x*a.y;},0);
  const remaining=points.map((_,i)=>i);if(area<0)remaining.reverse();
  const indices:number[]=[];
  while(remaining.length>3){
    let clipped=false;
    for(let i=0;i<remaining.length;i++){
      const a=remaining[(i-1+remaining.length)%remaining.length],b=remaining[i],c=remaining[(i+1)%remaining.length];
      if(cross(points[a],points[b],points[c])<=1e-7)continue;
      if(remaining.some(j=>j!==a&&j!==b&&j!==c&&cross(points[a],points[b],points[j])>=-1e-7&&cross(points[b],points[c],points[j])>=-1e-7&&cross(points[c],points[a],points[j])>=-1e-7))continue;
      indices.push(a,b,c);remaining.splice(i,1);clipped=true;break;
    }
    if(!clipped)throw new Error('海岸线无法生成地面，请检查交叉或重叠节点');
  }
  indices.push(...remaining);return indices;
}
