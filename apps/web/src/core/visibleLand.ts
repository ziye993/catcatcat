import { Frustum } from '@babylonjs/core/Maths/math.frustum';
import type { Scene } from '@babylonjs/core/scene';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';

export function groundArea(points: {x:number;z:number}[]) {
  return Math.abs(points.reduce((sum,a,i)=>{const b=points[(i+1)%points.length];return sum+a.x*b.z-b.x*a.z;},0))/2;
}
export function visibleLandFraction(scene:Scene,land:Vector3[]) {
  let polygon=land.map(p=>({x:p.x,z:p.z}));
  for(const plane of Frustum.GetPlanes(scene.getTransformMatrix())){
    const input=polygon;polygon=[];
    for(let i=0;i<input.length;i++){
      const a=input[i],b=input[(i+1)%input.length];
      const da=plane.normal.x*a.x+plane.normal.z*a.z+plane.d,db=plane.normal.x*b.x+plane.normal.z*b.z+plane.d;
      if(da>=0)polygon.push(a);
      if((da>=0)!==(db>=0)){const t=da/(da-db);polygon.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});}
    }
  }
  return groundArea(polygon)/Math.max(.0001,groundArea(land));
}
