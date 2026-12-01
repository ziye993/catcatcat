import { Canvg } from 'canvg';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import { Ray } from '@babylonjs/core/Culling/ray';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';

import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Engine } from '@babylonjs/core/Engines/engine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Culling/ray';
import { ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH, TERRAIN_BOUNDS, type Point } from './mapData';
import { castsBuildingShadow, spriteBox } from './townSprites';
import { layoutFinish, spriteAnchor, type TownLayout } from './townLayout';
import { isTownPiece } from './townPieces';
import { createOcean } from './ocean';
import { triangulateCoast } from './triangulateCoast';
import { buildBeachSkirt } from './islandTerrain';
import { visibleLandFraction } from './visibleLand';
import { createEnvironmentMaterial, updateEnvironmentMaterial, hasEnvironmentAnimation } from './environmentFrames';
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { buildTerrainMeshes } from './terrainMesh';
import { resolveIslands } from './terrain';
import { pointInPolygon } from './islandShape';

export const world = (x: number, y: number, height = 0) => new Vector3((x - MAP_WIDTH / 2) / 100, height, (MAP_HEIGHT / 2 - y) / 100);

export function createTownScene(canvas: HTMLCanvasElement, overlay: SVGSVGElement, opts?: { freeOrbit?: boolean; showMarkers?: boolean }) {
  const freeOrbit = opts?.freeOrbit === true;
  const showMarkers = opts?.showMarkers === true;
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true });
  engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio, 2));
  const scene = new Scene(engine);
  scene.clearColor = new Color4(.46, .66, .69, 1);
  scene.imageProcessingConfiguration.contrast = 1.08;
  scene.imageProcessingConfiguration.exposure = 1.02;
  const camera = new ArcRotateCamera('town-camera', -Math.PI / 2, Math.PI / 4, 22, Vector3.Zero(), scene);
  camera.minZ = .1; camera.maxZ = 200;
  camera.lowerBetaLimit = .01;
  camera.upperBetaLimit = freeOrbit ? Math.PI - .01 : Math.PI / 2 - .01;
  camera.lowerRadiusLimit = .5; camera.upperRadiusLimit = 100;
  // Game pitch stays fixed at 45° down; zoom only changes distance (radius).
  const gameBeta = Math.PI / 4;
  let lockedBeta = gameBeta;
  const lockCameraAngle = () => {
    if (freeOrbit) return;
    const min = camera.lowerBetaLimit ?? .01;
    const max = camera.upperBetaLimit ?? (Math.PI / 2 - .01);
    camera.beta = Math.min(max, Math.max(min, lockedBeta));
  };
  // Camera controls are explicit below: left drag is reserved for game drawing.
  const light = new HemisphericLight('daylight', new Vector3(-.5, 1, .3), scene);
  light.intensity = 1.05; light.groundColor = new Color3(.36, .31, .23);
  const material = (name: string, color: string) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(color); m.specularColor = Color3.Black();
    return m;
  };
  const shadowTexture = new DynamicTexture('sprite-contact-soft', { width: 128, height: 64 }, scene, false);
  const shadowContext = shadowTexture.getContext();
  const shadowGradient = shadowContext.createRadialGradient(64, 32, 3, 64, 32, 60);
  shadowGradient.addColorStop(0, 'rgba(35,45,31,.72)');
  shadowGradient.addColorStop(.42, 'rgba(35,45,31,.38)');
  shadowGradient.addColorStop(1, 'rgba(35,45,31,0)');
  shadowContext.clearRect(0, 0, 128, 64);
  shadowContext.fillStyle = shadowGradient;
  shadowContext.fillRect(0, 0, 128, 64);
  shadowTexture.hasAlpha = true;
  shadowTexture.update();
  const shadowMat = material('sprite-contact', '#ffffff');
  shadowMat.diffuseTexture = shadowTexture;
  shadowMat.useAlphaFromDiffuseTexture = true;
  shadowMat.alpha = 0.58;
  shadowMat.disableLighting = true;
  shadowMat.emissiveColor = Color3.FromHexString('#2c3526');
  shadowMat.transparencyMode = 2;
  const updateOcean = createOcean(scene);
  // A solid island mesh: triangulated surface, with a conical sand skirt instead of a cliff.
  const ring = ISLAND_SHAPE.sandPoints;
  const bounds=TERRAIN_BOUNDS,paintWidth=bounds.right-bounds.x,paintHeight=bounds.bottom-bounds.y;
  const positions: number[] = [], indices = triangulateCoast(ring), uvs: number[] = [];
  const add = (p: Point, h: number) => { const v = world(p.x, p.y, h); positions.push(v.x, v.y, v.z); uvs.push((p.x-bounds.x)/paintWidth, 1-(p.y-bounds.y)/paintHeight); };
  ring.forEach(p => add(p, 0));
  const ground = new Mesh('island-ground', scene);
  const vd = new VertexData(); vd.positions = positions; vd.indices = indices; vd.uvs = uvs;
  const normals: number[] = []; VertexData.ComputeNormals(positions, indices, normals); vd.normals = normals; vd.applyToMesh(ground);
  const groundMaterial = material('ground-paint', '#ffffff'); groundMaterial.backFaceCulling = false; groundMaterial.disableLighting = true; groundMaterial.emissiveColor = Color3.White();
  const textureWidth=Math.min(4096,Math.ceil(paintWidth)),textureHeight=Math.min(4096,Math.ceil(paintHeight));
  const texture = new DynamicTexture('painted-map', { width: textureWidth, height: textureHeight }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  texture.hasAlpha = false;
  texture.anisotropicFilteringLevel = 8;
  groundMaterial.diffuseTexture = texture; ground.material = groundMaterial;
  const skirt = buildBeachSkirt();
  VertexData.ComputeNormals(skirt.positions, skirt.indices, skirt.normals);
  const beach = new Mesh('beach-cone', scene);
  const beachData = new VertexData();
  beachData.positions = skirt.positions;
  beachData.indices = skirt.indices;
  beachData.colors = skirt.colors;
  beachData.normals = skirt.normals;
  beachData.applyToMesh(beach);
  const beachMat = material('beach-sand', '#ffffff');
  beachMat.backFaceCulling = false;
  beachMat.specularColor = Color3.Black();
  beach.material = beachMat;
  beach.isPickable = false;
  let disposed = false, paintVersion = 0;
  type OverlayRoute = { points: Point[]; color?: string; mark?: 1 | 2 };
  const inkPad = Math.max(MAP_WIDTH, MAP_HEIGHT) * 0.4;
  const inkBounds = {
    x: Math.min(TERRAIN_BOUNDS.x, -inkPad),
    y: Math.min(TERRAIN_BOUNDS.y, -inkPad),
    right: Math.max(TERRAIN_BOUNDS.right, MAP_WIDTH + inkPad),
    bottom: Math.max(TERRAIN_BOUNDS.bottom, MAP_HEIGHT + inkPad),
  };
  const inkW = inkBounds.right - inkBounds.x;
  const inkH = inkBounds.bottom - inkBounds.y;
  const inkScale = Math.min(2048 / inkW, 2048 / inkH);
  const inkTexW = Math.max(256, Math.round(inkW * inkScale));
  const inkTexH = Math.max(256, Math.round(inkH * inkScale));
  const inkTexture = new DynamicTexture('route-ink', { width: inkTexW, height: inkTexH }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  inkTexture.hasAlpha = true;
  inkTexture.wrapU = Texture.CLAMP_ADDRESSMODE;
  inkTexture.wrapV = Texture.CLAMP_ADDRESSMODE;
  inkTexture.anisotropicFilteringLevel = 8;
  const inkMat = material('route-ink', '#ffffff');
  inkMat.diffuseTexture = inkTexture;
  inkMat.useAlphaFromDiffuseTexture = true;
  inkMat.transparencyMode = 2;
  inkMat.disableLighting = true;
  inkMat.emissiveColor = Color3.White();
  inkMat.backFaceCulling = false;
  inkMat.disableDepthWrite = true;
  const inkMesh = new Mesh('route-ink', scene);
  const inkVd = new VertexData();
  const inkCorners = [
    { x: inkBounds.x, y: inkBounds.y },
    { x: inkBounds.right, y: inkBounds.y },
    { x: inkBounds.right, y: inkBounds.bottom },
    { x: inkBounds.x, y: inkBounds.bottom },
  ];
  const inkPos: number[] = [];
  for (const p of inkCorners) {
    const v = world(p.x, p.y, 0.06);
    inkPos.push(v.x, v.y, v.z);
  }
  inkVd.positions = inkPos;
  inkVd.indices = [0, 1, 2, 0, 2, 3];
  inkVd.uvs = [0, 1, 1, 1, 1, 0, 0, 0];
  const inkNorm: number[] = [];
  VertexData.ComputeNormals(inkPos, inkVd.indices, inkNorm);
  inkVd.normals = inkNorm;
  inkVd.applyToMesh(inkMesh);
  inkMesh.material = inkMat;
  inkMesh.isPickable = false;
  const toInk = (p: Point) => ({
    x: (p.x - inkBounds.x) * inkScale,
    y: (p.y - inkBounds.y) * inkScale,
  });
  const strokeRoute = (ctx: CanvasRenderingContext2D, points: Point[], mark: 1 | 2, color: string) => {
    if (points.length < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const draw = () => {
      ctx.beginPath();
      const first = toInk(points[0]);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < points.length; i += 1) {
        const pt = toInk(points[i]);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    };
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#3e4b36';
    ctx.lineWidth = (mark === 1 ? 13 : 14) * inkScale;
    draw();
    ctx.globalAlpha = 0.96;
    ctx.strokeStyle = color;
    ctx.lineWidth = (mark === 1 ? 9 : 10) * inkScale;
    draw();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = mark === 1 ? '#fff5df' : '#ffd0a1';
    ctx.lineWidth = 3 * inkScale;
    ctx.setLineDash([(mark === 1 ? 9 : 7) * inkScale, (mark === 1 ? 11 : 9) * inkScale]);
    draw();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  };
  const setRoutes = (routes: OverlayRoute[]) => {
    const ctx = inkTexture.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, inkTexW, inkTexH);
    for (const route of routes) {
      const mark = route.mark === 2 ? 2 : 1;
      const color = route.color?.startsWith('#') ? route.color : mark === 1 ? '#e77e3f' : '#9a513a';
      strokeRoute(ctx, route.points, mark, color);
    }
    inkTexture.update();
  };
  setRoutes([]);
  const paint = (svg: string) => {
    const version = ++paintVersion;
    const fallback = texture.getContext();
    fallback.fillStyle = "#b5bd83";
    fallback.fillRect(0, 0, textureWidth, textureHeight);
    texture.update();
    const offscreen = document.createElement("canvas");
    offscreen.width = textureWidth;
    offscreen.height = textureHeight;
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;
    const documentSvg=new DOMParser().parseFromString(svg,'image/svg+xml');
    documentSvg.documentElement.setAttribute('width',String(textureWidth));
    documentSvg.documentElement.setAttribute('height',String(textureHeight));
    documentSvg.documentElement.setAttribute('preserveAspectRatio','none');
    void Canvg.from(ctx, new XMLSerializer().serializeToString(documentSvg), { ignoreClear: true }).then(async (renderer) => {
      await renderer.render();
      if (disposed || version !== paintVersion) return;
      const dest = texture.getContext();
      dest.drawImage(offscreen, 0, 0);
      texture.update();
    }).catch(() => {
      if (disposed || version !== paintVersion) return;
      texture.update();
    });
  };
  let buildings: Mesh[] = [];
  let billboards: { mesh: Mesh; anchor: Vector3; offset: number }[] = [];
  const materials = new Map<string, ShaderMaterial>();
  let animationTime=0,previousTime=performance.now(),animated=true;
  let terrainKey = '';
  let terrainRings: Point[][] = [ISLAND_SHAPE.sandPoints];
  let multiIsland = false;
  const onTerrain = (x: number, y: number) => terrainRings.some(ring => pointInPolygon({x,y}, ring));
  const setLayout = (layout: TownLayout) => {
    const islands = resolveIslands(layout);
    const key = JSON.stringify(islands.map(i=>i.knots));
    if (key !== terrainKey) {
      const mesh = buildTerrainMeshes(islands);
      const surface = new VertexData();
      surface.positions=mesh.positions; surface.indices=mesh.indices; surface.uvs=mesh.uvs;
      const normals:number[]=[]; VertexData.ComputeNormals(mesh.positions,mesh.indices,normals); surface.normals=normals;
      surface.applyToMesh(ground);
      const wall=new VertexData(),wallNormals:number[]=[];
      wall.positions=mesh.sides.positions;wall.indices=mesh.sides.indices;wall.colors=mesh.sides.colors;
      VertexData.ComputeNormals(mesh.sides.positions,mesh.sides.indices,wallNormals);wall.normals=wallNormals;wall.applyToMesh(beach);
      ground.setEnabled(islands.length>0);beach.setEnabled(islands.length>0);
      terrainRings=mesh.rings;multiIsland=layout.islands!==undefined;
      updateOcean.setCoasts(terrainRings);
      terrainKey=key;
    }
    updateOcean.setSettings(layout.coast,terrainRings);
    buildings.forEach(m => m.dispose()); buildings = []; billboards = [];
    for (const sprite of layout.sprites) {
      const box = spriteBox(sprite);
      if (isTownPiece(sprite.id) || (!showMarkers && (box.id === "start" || box.id === "finish"))) continue;
      const matKey = box.id + (sprite.flip ? ':flip' : '') + (sprite.tint ? `:${sprite.tint}` : '') + (sprite.src ? `:${sprite.src}` : '');
      let mat = materials.get(matKey);
      if (!mat) {
        mat = createEnvironmentMaterial(scene,box.id, Boolean(sprite.flip), sprite.tint, sprite.src, sprite.assetAnimated);materials.set(matKey, mat);
      }
      const mesh = CreatePlane(sprite.uid, { width: box.width / 100, height: box.height / 100 }, scene);
      mesh.material = mat; mesh.isPickable = true;
      mesh.metadata={environmentFrames:sprite.assetAnimated||hasEnvironmentAnimation(box.id),assetId:box.id};
        const flat = /^(water-|coast|reef|farm-plot|bridge-|pier)/.test(box.id);
        mesh.metadata.occludesCats = !flat;
      if (flat) {
        mesh.rotation.x = Math.PI / 2; mesh.rotation.y = -box.rotate * Math.PI / 180;
        const x = box.x + box.width/2, y = box.y + box.height/2;
        mesh.position = world(x, y, onTerrain(x,y) ? .015 : -.245);
      } else {
        mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
        const foot = box.id === 'start' ? .72 : box.id === 'finish' ? .58 : .92;
        const point = box.id === 'start' ? spriteAnchor(sprite) : box.id === 'finish' ? layoutFinish({ sprites: [sprite], rivers: [] })
          : { x: box.x + box.width / 2, y: box.y + box.height * foot };
        const onLand = onTerrain(point.x,point.y);
        const anchor = world(point.x, point.y, onLand ? .025 : -.245);
        billboards.push({ mesh, anchor, offset: box.height * (foot - .5) / 100 });
        if (onLand && castsBuildingShadow(box.id)) {
          const disc = CreatePlane(`sh-${sprite.uid}`, { width: box.width / 100, height: box.width * 0.4 / 100 }, scene);
          disc.rotation.x = Math.PI / 2;
          disc.position = world(point.x, point.y, 0.02);
          disc.material = shadowMat; disc.isPickable = false;
          buildings.push(disc);
        }
      }
      buildings.push(mesh);
    }
  };
  const project = (x: number, y: number, h = 0) => Vector3.Project(world(x, y, h), Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(canvas.clientWidth, canvas.clientHeight));
  const pickPlane = Plane.FromPositionAndNormal(Vector3.Zero(), Vector3.Up());
  const pick = (clientX: number, clientY: number): Point | null => {
    const rect = canvas.getBoundingClientRect();
    const ray = scene.createPickingRay(clientX - rect.left, clientY - rect.top, Matrix.Identity(), camera);
    const dist = ray.intersectsPlane(pickPlane);
    if (dist == null || dist < 0) return null;
    const p = ray.origin.add(ray.direction.scale(dist));
    return { x: p.x * 100 + MAP_WIDTH / 2, y: MAP_HEIGHT / 2 - p.z * 100 };
  };
  const pickSprite = (clientX: number, clientY: number): string | null => {
    const rect = canvas.getBoundingClientRect();
    const hit = scene.pick(
      clientX - rect.left,
      clientY - rect.top,
      (mesh) => mesh.isPickable && mesh !== ground && !mesh.name.startsWith("sh-"),
    );
    return hit?.pickedMesh?.name ?? null;
  };
  const sandRing = ISLAND_SHAPE.sandPoints;
  const landStride = Math.max(1, Math.ceil(sandRing.length / 64));
  const land=sandRing.filter((_,i)=>i%landStride===0).map(p=>world(p.x,p.y));
  const limitView=()=>{
    if (freeOrbit) {
      camera.getViewMatrix(true);scene.updateTransformMatrix(true);
      return;
    }
    lockCameraAngle();
    camera.getViewMatrix(true);scene.updateTransformMatrix(true);
    if(multiIsland || visibleLandFraction(scene,land)<=.97)return;
    let near=camera.lowerRadiusLimit ?? .5,far=camera.radius;
    for(let i=0;i<18;i++){
      camera.radius=(near+far)/2;lockCameraAngle();camera.getViewMatrix(true);scene.updateTransformMatrix(true);
      if(visibleLandFraction(scene,land)>.97)far=camera.radius;else near=camera.radius;
    }
    camera.radius=near;lockCameraAngle();camera.getViewMatrix(true);scene.updateTransformMatrix(true);
  };
  const reset = () => {
    camera.setTarget(new Vector3(0, 0, canvas.clientWidth < 600 ? 0 : -1.15));
    camera.alpha = -Math.PI / 2;
    camera.radius = canvas.clientWidth < 600 ? 38 : 26;
    if (freeOrbit) {
      camera.beta = canvas.clientWidth < 600 ? .47 : .5;
      camera.getViewMatrix(true);scene.updateTransformMatrix(true);
      return;
    }
    lockedBeta = gameBeta;
    camera.beta = gameBeta;
    lockCameraAngle();
    limitView();
  };
  let onFrame: (() => void) | null = null;
  let lastCamA = NaN, lastCamB = NaN, lastCamR = NaN;
  const limitViewIfNeeded = () => {
    lockCameraAngle();
    if (camera.alpha === lastCamA && camera.beta === lastCamB && camera.radius === lastCamR) {
      camera.getViewMatrix(true);scene.updateTransformMatrix(true);
      return;
    }
    lastCamA = camera.alpha; lastCamB = camera.beta; lastCamR = camera.radius;
    limitView();
  };
  const resize = new ResizeObserver(() => { engine.resize(); if (!freeOrbit) reset(); }); resize.observe(canvas); reset();
  let lastOcclusionUpdate = 0;
  engine.runRenderLoop(() => {
    const now=performance.now();
    if(animated&&!document.hidden)animationTime+=Math.min((now-previousTime)/1000,.1);
    previousTime=now;
    limitViewIfNeeded();
    updateOcean(animationTime);
    materials.forEach(m=>updateEnvironmentMaterial(m,animationTime));
    const up = camera.getDirection(Vector3.Up());
    for (const billboard of billboards) billboard.mesh.position.copyFrom(billboard.anchor.add(up.scale(billboard.offset)));
    scene.render();
    const updateOcclusion = now - lastOcclusionUpdate >= 180;
    if (updateOcclusion) lastOcclusionUpdate = now;
    overlay.querySelectorAll<SVGGElement>('[data-world-x]').forEach(el => {
      const x = Number(el.dataset.worldX), y = Number(el.dataset.worldY);
      const p = project(x, y, .05), above = project(x, y, .55);
      const projectedScale = Math.hypot(p.x - above.x, p.y - above.y) / 50;
      const catWidth = Number(el.dataset.catWidth ?? 64);
      // Keep the billboard legible when the camera zooms out, including the local player.
      const minimum = el.dataset.catSelf === 'true' ? 48 : 38;
      const scale = Math.max(minimum / catWidth, projectedScale);
      el.setAttribute('transform', `translate(${p.x} ${p.y}) scale(${scale})`);
      el.style.visibility = p.z < 0 || p.z > 1 ? 'hidden' : 'visible';
      if (updateOcclusion && el.dataset.catId) {
        const target = world(x, y, .05).add(up.scale(catWidth * .0045));
        const ray = Ray.CreateNewFromTo(camera.globalPosition, target);
        const obstruction = scene.pickWithRay(ray, mesh => mesh.metadata?.occludesCats === true, true);
        const occluded = Boolean(obstruction?.hit && obstruction.distance < ray.length - .03);
        el.dataset.catOccluded = String(occluded);
        el.style.opacity = occluded && el.dataset.catSelf !== 'true' ? '0' : '1';
        const sprite = el.querySelector<SVGGElement>('[data-cat-sprite]');
        if (sprite) sprite.style.opacity = occluded ? el.dataset.catSelf === 'true' ? '.42' : '0' : '1';
      }
    });
    onFrame?.();
  });
  const zoom = (factor: number) => {
    camera.radius = Math.max(camera.lowerRadiusLimit ?? .5, Math.min(100, camera.radius * factor));
    if (!freeOrbit) {
      lockCameraAngle();
      limitView();
    }
  };
  const setAnimated=(value:boolean)=>{animated=value;};
  return {
    scene, camera, paint, setLayout, setRoutes, project, pick, pickSprite, reset, zoom, setAnimated,
    resize: () => { engine.resize(); },
    setOnFrame: (fn: (() => void) | null) => { onFrame = fn; },
    dispose: () => {
      disposed = true;
      onFrame = null;
      resize.disconnect();
      scene.dispose();
      engine.dispose();
    },
  };
}
export type TownScene = ReturnType<typeof createTownScene>;



