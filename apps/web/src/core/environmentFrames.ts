import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial';
import {Texture} from '@babylonjs/core/Materials/Textures/texture';
import {VideoTexture} from '@babylonjs/core/Materials/Textures/videoTexture';
import type {Scene} from '@babylonjs/core/scene';
import {Vector2, Vector3} from '@babylonjs/core/Maths/math.vector';
import data from './data/environment-animations.json';

export type EnvironmentClip={file:string;columns:number;rows:number;count:number;fps:number;width:number;height:number;padding:number;action:string};
export const environmentClips:Record<string,EnvironmentClip>=data.assets;
export function hasEnvironmentAnimation(id:string){return Boolean(environmentClips[id]);}
function tintVec(hex?:string){
  if(!hex||!/^#[0-9a-fA-F]{6}$/.test(hex))return [1,1,1] as const;
  const n=parseInt(hex.slice(1),16);
  return [((n>>16)&255)/255,((n>>8)&255)/255,(n&255)/255] as const;
}
export function createEnvironmentMaterial(scene:Scene,id:string,mirror=false,tint?:string,sourceUrl?:string,atlasAnimated=false){
  const isVideo=Boolean(sourceUrl&&/\.(mp4|webm)(?:$|[?#])/i.test(sourceUrl));
  const clip=!isVideo&&(atlasAnimated||!sourceUrl)?environmentClips[id]:undefined;
  const rgb=tintVec(tint);
  const material=new ShaderMaterial(`environment-frames-${id}${mirror?'-flip':''}${tint??''}`,scene,{
    vertexSource:`precision highp float;attribute vec3 position;attribute vec2 uv;uniform mat4 worldViewProjection;varying vec2 vUV;void main(){vUV=uv;gl_Position=worldViewProjection*vec4(position,1.);}`,
    fragmentSource:`precision highp float;varying vec2 vUV;uniform sampler2D sprite;uniform float frame;uniform vec2 grid;uniform vec2 inset;uniform float mirror;uniform vec3 tint;void main(){vec2 uv=vUV;if(mirror>.5)uv.x=1.-uv.x;vec2 cell=vec2(mod(frame,grid.x),grid.y-1.-floor(frame/grid.x));vec2 sampleUV=(cell+mix(inset,vec2(1.)-inset,uv))/grid;vec4 color=texture2D(sprite,sampleUV);if(color.a<.015)discard;gl_FragColor=vec4(color.rgb*tint,color.a);}`,
  },{attributes:['position','uv'],uniforms:['worldViewProjection','frame','grid','inset','mirror','tint'],samplers:['sprite'],needAlphaBlending:true});
  const textureUrl=sourceUrl||(clip
    ? `https://ziye993.cn:40014/static/share/CatCatCat/media/assets/environment/v002/${clip.file}`
    : `https://ziye993.cn:40014/static/share/CatCatCat/media/atlas/${id}.png`);
  const texture=isVideo
    ? new VideoTexture(`environment-video-${id}`,textureUrl,scene,false,true,Texture.BILINEAR_SAMPLINGMODE,{autoPlay:true,loop:true,muted:true})
    : new Texture(textureUrl,scene,false,true,Texture.BILINEAR_SAMPLINGMODE);
  texture.hasAlpha=true;
  material.setTexture('sprite',texture);material.setVector2('grid',new Vector2(clip?.columns??1,clip?.rows??1));material.setFloat('frame',0);material.backFaceCulling=false;
  material.setFloat('mirror',mirror?1:0);
  material.setVector3('tint', new Vector3(rgb[0], rgb[1], rgb[2]));
  material.setVector2('inset',clip?new Vector2(clip.padding/(clip.width+clip.padding*2),clip.padding/(clip.height+clip.padding*2)):Vector2.Zero());
  material.metadata={clip,lastFrame:0};
  return material;
}
export function updateEnvironmentMaterial(material:ShaderMaterial,time:number){
  const clip=material.metadata.clip as EnvironmentClip|undefined;
  if(!clip)return;
  const frame=Math.floor(time*clip.fps)%clip.count;
  if(frame!==material.metadata.lastFrame){material.setFloat('frame',frame);material.metadata.lastFrame=frame;}
}
