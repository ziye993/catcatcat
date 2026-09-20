import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import type { Scene } from '@babylonjs/core/scene';
import { ISLAND, ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH } from './mapData';
import { readCoast, fittedSea } from './coastSettings';

export function createOcean(scene: Scene) {
  const settings=readCoast();
  const fitted=settings?.autoSea ? fittedSea(settings.knots) : null;
  const infinite=!fitted&&settings?.infiniteSea!==false;
  const sea = CreateGround('ocean-water', {width:1,height:1}, scene);
  sea.scaling.x=(settings?.seaWidth??MAP_WIDTH)/100;sea.scaling.z=(settings?.seaHeight??MAP_HEIGHT)/100;
  if(fitted){sea.scaling.x=fitted.width/100;sea.scaling.z=fitted.height/100;sea.position.x=(fitted.cx-MAP_WIDTH/2)/100;sea.position.z=(MAP_HEIGHT/2-fitted.cy)/100;}
  sea.position.y = -.28; sea.isPickable = false;
  const material = new ShaderMaterial('animated-water', scene, {
    vertexSource: `precision highp float;
      attribute vec3 position; uniform mat4 worldViewProjection; uniform mat4 world; varying vec2 water;
      void main(){water=(world*vec4(position,1.)).xz;gl_Position=worldViewProjection*vec4(position,1.);}`,
    fragmentSource: `precision highp float;
      varying vec2 water; uniform float time;
      void main(){
        vec2 p=water;
        float swell=sin(p.x*.72+p.y*.43+time*.32)*sin(p.y*.91-p.x*.23-time*.21);
        float ripple=sin(p.y*10.+sin(p.x*3.1+time*.45)*1.2+sin(p.x*.81+p.y*1.7)-time*1.1);
        float broken=pow(max(0.,sin(p.x*2.4+p.y*.7+sin(p.y*1.3)+time*.28)),8.);
        float glint=pow(max(0.,ripple),22.)*broken;
        vec3 deep=vec3(.105,.365,.43), blue=vec3(.25,.55,.565);
        vec3 color=mix(deep,blue,.57+swell*.13);
        color+=glint*vec3(.18,.23,.19);
        float broad=sin(p.x*.22+p.y*.18+time*.08)*.025;
        gl_FragColor=vec4(color+broad,1.);
      }`,
  }, {attributes:['position'],uniforms:['worldViewProjection','world','time']});
  sea.material=material;
  // Continue the water beyond the editable sea bounds so the camera never exposes a hard edge.
  const horizon = CreateGround('ocean-horizon', {width:1,height:1}, scene);
  horizon.position.y=-.29;horizon.material=material;horizon.isPickable=false;
  const ring=ISLAND_SHAPE.sandPoints;
  function ribbon(name:string,inside:number,outside:number,height:number,foam:boolean) {
    const positions:number[]=[],indices:number[]=[],colors:number[]=[],normals:number[]=[];
    ring.forEach((p,i)=>{
      const dx=p.x-ISLAND.cx,dy=p.y-ISLAND.cy,len=Math.hypot(dx,dy);
      const vary=1+Math.sin(i*.19)*.2;
      for(const [offset,alpha] of [[inside,foam?.65:.66],[outside,0]] as const){
        positions.push((p.x+dx/len*offset*vary-MAP_WIDTH/2)/100,height,(MAP_HEIGHT/2-p.y-dy/len*offset*vary)/100);
        colors.push(...(foam?[.94,.96,.86]:[.34,.67,.62]),foam?alpha:alpha*.68);
        normals.push(0,1,0);
      }
      const a=i*2,b=((i+1)%ring.length)*2;indices.push(a,b,a+1,b,b+1,a+1);
    });
    const mesh=new Mesh(name,scene),data=new VertexData();data.positions=positions;data.indices=indices;data.colors=colors;data.normals=normals;data.applyToMesh(mesh);
    const mat=new StandardMaterial(`${name}-color`,scene);mat.disableLighting=true;mat.emissiveColor=Color3.White();mat.backFaceCulling=false;mat.specularColor=Color3.Black();mat.transparencyMode=2;
    mesh.material=mat;mesh.hasVertexAlpha=true;mesh.isPickable=false;
    return mesh;
  }
  ribbon('turquoise-shallows',-6,130,-.255,false);
  const foam=ribbon('shore-break',1,17,-.235,true);
  const second=ribbon('outer-ripples',28,36,-.24,true);
  return (seconds:number)=>{
    if(scene.activeCamera){const c=scene.activeCamera;horizon.position.x=c.globalPosition.x;horizon.position.z=c.globalPosition.z;horizon.scaling.x=c.maxZ*4;horizon.scaling.z=c.maxZ*4;}
    if(infinite&&scene.activeCamera){
      const camera=scene.activeCamera;
      sea.position.x=camera.globalPosition.x;sea.position.z=camera.globalPosition.z;
      sea.scaling.x=camera.maxZ*4;sea.scaling.z=camera.maxZ*4;
    }
    material.setFloat('time',seconds);
    foam.visibility=.52+.22*Math.sin(seconds*1.1);
    second.visibility=.17+.1*Math.sin(seconds*.85+2);
    const scale=1+(.5+.5*Math.sin(seconds*.65))*.006;
    second.scaling.x=scale;second.scaling.z=scale;
  };
}
