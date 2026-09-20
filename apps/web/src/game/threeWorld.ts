/**
 * Live 3D match world: map props at 2D-relative positions, cats that move,
 * body tint by status (fight=red, play=blue, …).
 */
import * as THREE from 'three';
import type { CatState, MapElements, PlayerPublic, RoomState, SupplyRuntime } from '@catcatcat/shared';
import { mapSizeToWorld, mapToWorld } from './worldCoords';
import {
  type CatActor,
  createCatActor,
  createDecor,
  createFinishMarker,
  createSpawnPad,
  createSupplyCrate,
  preloadWorldModels,
  tintCat,
} from './worldModels';

export type GameWorldFrame = {
  mapId: string;
  width: number;
  height: number;
  elements: MapElements;
  players: PlayerPublic[];
  cats: CatState[];
  supplies?: SupplyRuntime[];
  followPlayerId?: string | null;
};

export type GameWorldHandle = {
  setFrame: (frame: GameWorldFrame) => void;
  dispose: () => void;
};

export function mountGameWorld(canvas: HTMLCanvasElement): GameWorldHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x9ed8f0, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ed8f0);
  scene.fog = new THREE.Fog(0x9ed8f0, 40, 160);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  camera.position.set(18, 22, 22);

  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x3d6b2e, 0.95));
  const sun = new THREE.DirectionalLight(0xfff4dc, 1.1);
  sun.position.set(28, 40, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  scene.add(new THREE.DirectionalLight(0xb8d4ff, 0.22).translateX(-16).translateY(10));

  const staticRoot = new THREE.Group();
  const catRoot = new THREE.Group();
  scene.add(staticRoot, catRoot);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 80),
    new THREE.MeshStandardMaterial({ color: 0x7cbc4a, roughness: 0.92 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  staticRoot.add(ground);

  const cats = new Map<string, CatActor>();
  const look = new THREE.Vector3();
  const camGoal = new THREE.Vector3();
  let mapKey = '';
  let mapW = 960;
  let mapH = 640;
  let frame: GameWorldFrame | null = null;

  void preloadWorldModels().then(() => {
    mapKey = '';
    cats.forEach((actor) => catRoot.remove(actor.root));
    cats.clear();
    if (frame) setFrame(frame);
  });

  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  function rebuildMap(next: GameWorldFrame) {
    mapW = next.width;
    mapH = next.height;
    const { w, h } = mapSizeToWorld(mapW, mapH);
    ground.geometry.dispose();
    ground.geometry = new THREE.PlaneGeometry(w + 16, h + 16);

    while (staticRoot.children.length) {
      const ch = staticRoot.children[0];
      staticRoot.remove(ch);
    }
    staticRoot.add(ground);

    const pad = 8;
    scene.fog = new THREE.Fog(0x9ed8f0, Math.max(30, Math.min(w, h) * 0.45), Math.max(w, h) + 40);
    sun.shadow.camera.left = -(w / 2 + pad);
    sun.shadow.camera.right = w / 2 + pad;
    sun.shadow.camera.top = h / 2 + pad;
    sun.shadow.camera.bottom = -(h / 2 + pad);
    sun.shadow.camera.far = 120;
    sun.shadow.camera.updateProjectionMatrix();

    const el = next.elements;
    const fin = mapToWorld(el.finish.x, el.finish.y, mapW, mapH);
    const finish = createFinishMarker(40);
    finish.position.set(fin.x, 0, fin.z);
    staticRoot.add(finish);

    for (const s of el.spawns) {
      const p = next.players.find((pl) => pl.spawnId === s.id);
      const pos = mapToWorld(s.x, s.y, mapW, mapH);
      const padMesh = createSpawnPad(p?.color ?? '#fff3cd');
      padMesh.position.set(pos.x, 0.03, pos.z);
      staticRoot.add(padMesh);
    }

    for (const sup of el.supplies) {
      const pos = mapToWorld(sup.x, sup.y, mapW, mapH);
      const crate = createSupplyCrate();
      crate.position.set(pos.x, 0, pos.z);
      crate.rotation.y = (sup.x + sup.y) * 0.01;
      staticRoot.add(crate);
    }

    for (const d of el.decors) {
      const pos = mapToWorld(d.x, d.y, mapW, mapH);
      const node = createDecor(d.kind, d.w, d.h);
      node.position.set(pos.x, node.position.y, pos.z);
      node.rotation.y = (d.x * 0.013 + d.y * 0.007) % (Math.PI * 2);
      staticRoot.add(node);
    }
  }

  function syncCats(next: GameWorldFrame) {
    const live = new Set(next.cats.map((c) => c.playerId));
    for (const [id, actor] of cats) {
      if (live.has(id)) continue;
      catRoot.remove(actor.root);
      cats.delete(id);
    }
    for (const cat of next.cats) {
      const player = next.players.find((p) => p.id === cat.playerId);
      let actor = cats.get(cat.playerId);
      if (!actor) {
        actor = createCatActor(player?.color ?? '#f2c28a');
        cats.set(cat.playerId, actor);
        catRoot.add(actor.root);
        const spawn = mapToWorld(cat.x, cat.y, mapW, mapH);
        actor.root.position.set(spawn.x, 0, spawn.z);
        tintCat(actor, cat.status, player?.color ?? '#f2c28a');
      }
      const pos = mapToWorld(cat.x, cat.y, mapW, mapH);
      actor.tx = pos.x;
      actor.tz = pos.z;
      if (actor.status !== cat.status) tintCat(actor, cat.status, player?.color ?? '#f2c28a');
    }
  }

  function setFrame(next: GameWorldFrame) {
    frame = next;
    const key = `${next.mapId}:${next.width}x${next.height}:${next.elements.decors.length}`;
    if (key !== mapKey) {
      mapKey = key;
      rebuildMap(next);
    }
    syncCats(next);
  }

  const clock = new THREE.Clock();
  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    const followId = frame?.followPlayerId;
    let follow: CatActor | undefined;

    for (const [id, actor] of cats) {
      const dx = actor.tx - actor.root.position.x;
      const dz = actor.tz - actor.root.position.z;
      const dist = Math.hypot(dx, dz);
      const k = 1 - Math.exp(-10 * dt);
      actor.root.position.x += dx * k;
      actor.root.position.z += dz * k;
      if (dist > 0.04) actor.root.rotation.y = Math.atan2(dx, dz);

      if (actor.status === 'fighting') {
        actor.root.position.y = 0.08;
        actor.root.rotation.z = Math.sin(t * 18) * 0.12;
      } else if (actor.status === 'playing') {
        actor.root.position.y = 0.12 + Math.abs(Math.sin(t * 6)) * 0.28;
        actor.root.rotation.z = Math.sin(t * 4) * 0.08;
      } else if (actor.status === 'collecting') {
        actor.root.position.y = 0.05;
        actor.root.rotation.z = Math.sin(t * 3) * 0.06;
      } else if (actor.status === 'finished') {
        actor.root.position.y = 0.2 + Math.sin(t * 2) * 0.08;
        actor.root.rotation.z = 0;
      } else {
        actor.root.position.y = dist > 0.08 ? Math.abs(Math.sin(t * 10)) * 0.1 : 0;
        actor.root.rotation.z *= 1 - Math.min(1, dt * 8);
      }
      if (actor.mixer) {
        actor.mixer.timeScale =
          actor.status === 'fighting' ? 1.6 : actor.status === 'playing' ? 1.25 : dist > 0.08 ? 1 : 0.35;
        actor.mixer.update(dt);
      }
      if (id === followId) follow = actor;
    }

    if (follow) {
      camGoal.set(follow.root.position.x + 16, 20, follow.root.position.z + 16);
      look.set(follow.root.position.x, 1.2, follow.root.position.z);
    } else {
      camGoal.set(18, 24, 22);
      look.set(0, 0, 0);
    }
    camera.position.lerp(camGoal, 1 - Math.exp(-3 * dt));
    camera.lookAt(look);
    renderer.render(scene, camera);
  };
  tick();

  return {
    setFrame,
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      ground.geometry.dispose();
      (ground.material as { dispose: () => void }).dispose();
    },
  };
}
