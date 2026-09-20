/**
 * Low-poly demo props (Kenney / Quaternius CC0 style).
 * Drop GLBs into /models to replace fallbacks:
 *   cat.glb  tree.glb  rock.glb  house.glb  flower.glb
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { CatStatus, DecorKind } from '@catcatcat/shared';
import { mapItemDef } from '@catcatcat/shared';

export const STATUS_TINT: Record<CatStatus, number> = {
  moving: 0xffffff,
  collecting: 0xffcc33,
  playing: 0x3d8bfd,
  fighting: 0xe53935,
  finished: 0xfff6c2,
};

type GltfTemplate = { scene: THREE.Object3D; animations: THREE.AnimationClip[] };

const templates = new Map<string, GltfTemplate | null>();
const inflight = new Map<string, Promise<GltfTemplate | null>>();
const loader = new GLTFLoader();

const MODEL_URL: Record<string, string> = {
  cat: 'https://ziye993.cn:40014/static/share/CatCatCat/media/models/cat.glb',
  fish: 'https://ziye993.cn:40014/static/share/CatCatCat/media/models/fish.glb',
  tree: 'https://ziye993.cn:40014/static/share/CatCatCat/media/models/tree.glb',
  rock: 'https://ziye993.cn:40014/static/share/CatCatCat/media/models/rock.glb',
  house: 'https://ziye993.cn:40014/static/share/CatCatCat/media/models/house.glb',
  flower: 'https://ziye993.cn:40014/static/share/CatCatCat/media/models/flower.glb',
};

const REQUIRED_MODELS = ['cat', 'fish'] as const;

export function preloadWorldModels(): Promise<void> {
  return Promise.all(REQUIRED_MODELS.map((k) => loadTemplate(MODEL_URL[k]))).then(() => undefined);
}

function loadTemplate(url: string): Promise<GltfTemplate | null> {
  if (templates.has(url)) return Promise.resolve(templates.get(url)!);
  const hit = inflight.get(url);
  if (hit) return hit;
  const p = new Promise<GltfTemplate | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const tpl = { scene: gltf.scene, animations: gltf.animations ?? [] };
        templates.set(url, tpl);
        inflight.delete(url);
        resolve(tpl);
      },
      undefined,
      () => {
        templates.set(url, null);
        inflight.delete(url);
        resolve(null);
      },
    );
  });
  inflight.set(url, p);
  return p;
}

function cloneTemplate(urlKey: string): THREE.Object3D | null {
  const tpl = templates.get(MODEL_URL[urlKey] ?? '');
  if (!tpl) return null;
  const root = SkeletonUtils.clone(tpl.scene) as THREE.Object3D;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => m.clone());
    } else if (mesh.material) {
      mesh.material = mesh.material.clone();
    }
  });
  normalizeHeight(root, urlKey === 'cat' ? 1.6 : 2.4);
  return root;
}

function normalizeHeight(obj: THREE.Object3D, targetH: number) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const h = Math.max(size.y, 0.001);
  const s = targetH / h;
  obj.scale.multiplyScalar(s);
  box.setFromObject(obj);
  obj.position.y -= box.min.y;
}

export type CatActor = {
  root: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  status: CatStatus;
  tx: number;
  tz: number;
  mixer: THREE.AnimationMixer | null;
};

export function createCatActor(playerColor: string): CatActor {
  const root = new THREE.Group();
  const gltf = cloneTemplate('cat');
  const mats: THREE.MeshStandardMaterial[] = [];
  let mixer: THREE.AnimationMixer | null = null;
  if (gltf) {
    root.add(gltf);
    collectMats(gltf, mats);
    const tpl = templates.get(MODEL_URL.cat);
    if (tpl?.animations.length) {
      mixer = new THREE.AnimationMixer(gltf);
      const clip =
        tpl.animations.find((a) => /walk|run|idle/i.test(a.name)) ?? tpl.animations[0];
      mixer.clipAction(clip).play();
    }
  } else {
    const built = makeCubeCat(playerColor);
    root.add(built.root);
    mats.push(...built.mats);
  }
  return { root, mats, status: 'moving', tx: 0, tz: 0, mixer };
}

export function tintCat(actor: CatActor, status: CatStatus, playerColor: string) {
  actor.status = status;
  const hex = status === 'moving' ? playerColor : STATUS_TINT[status];
  const emissive = status === 'fighting' || status === 'playing' ? 0.35 : 0.06;
  for (const m of actor.mats) {
    m.color.set(hex);
    if ('emissive' in m) {
      m.emissive.set(hex);
      m.emissiveIntensity = emissive;
    }
  }
}

export function createDecor(kind: DecorKind, w = 48, h = 48): THREE.Object3D {
  const key = decorModelKey(kind);
  const gltf = key ? cloneTemplate(key) : null;
  if (gltf) {
    const s = Math.max(w, h) * 0.1 * 0.55;
    gltf.scale.multiplyScalar(s / 2.4);
    return gltf;
  }
  return makeFallbackDecor(kind, w, h);
}

export function createFinishMarker(radiusPx: number): THREE.Group {
  const g = new THREE.Group();
  const r = Math.max(1.2, radiusPx * PX);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r * 0.72, r, 32),
    new THREE.MeshStandardMaterial({ color: 0xffc107, roughness: 0.55, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.receiveShadow = true;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.14, 4.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xefebe4, roughness: 0.5 }),
  );
  pole.position.y = 2.1;
  pole.castShadow = true;
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xff7043, roughness: 0.45, side: THREE.DoubleSide }),
  );
  flag.position.set(1.15, 3.4, 0);
  g.add(ring, pole, flag);
  return g;
}

export function createSpawnPad(color: string): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 20),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  mesh.receiveShadow = true;
  return mesh;
}

export function createSupplyCrate(): THREE.Group {
  const g = new THREE.Group();
  const fish = cloneTemplate('fish');
  if (fish) {
    fish.scale.multiplyScalar(0.7);
    g.add(fish);
    return g;
  }
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.1, 1.5),
    new THREE.MeshStandardMaterial({ color: 0xd4a574, roughness: 0.65 }),
  );
  box.position.y = 0.55;
  box.castShadow = true;
  box.receiveShadow = true;
  const bait = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x5cb8e6, roughness: 0.4 }),
  );
  bait.scale.set(1.4, 0.7, 0.55);
  bait.position.set(0, 1.25, 0);
  bait.castShadow = true;
  g.add(box, bait);
  return g;
}

const PX = 0.1;

function decorModelKey(kind: DecorKind): string | null {
  if (kind.startsWith('tree') || kind === 'grove' || kind === 'forest') return 'tree';
  if (kind.includes('rock') || kind === 'mountain') return 'rock';
  if (kind === 'manor' || kind === 'village') return 'house';
  if (kind.startsWith('flower')) return 'flower';
  return null;
}

function collectMats(obj: THREE.Object3D, out: THREE.MeshStandardMaterial[]) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list) {
      if (m && (m as THREE.MeshStandardMaterial).color) out.push(m as THREE.MeshStandardMaterial);
    }
  });
}

function makeCubeCat(playerColor: string) {
  const root = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: playerColor || '#f2c28a', roughness: 0.55 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x5a4638, roughness: 0.6 });
  const nose = new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.7, 0.85), fur);
  body.position.y = 0.55;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.62), fur);
  head.position.set(0.52, 1.05, 0);
  head.castShadow = true;
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 5), dark);
  earL.position.set(0.38, 1.42, 0.18);
  const earR = earL.clone();
  earR.position.z = -0.18;
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.28), nose);
  snout.position.set(0.86, 0.95, 0);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.7), dark);
  tail.position.set(-0.7, 0.7, 0);
  tail.rotation.y = 0.4;
  tail.castShadow = true;
  root.add(body, head, earL, earR, snout, tail);
  return { root, mats: [fur, dark, nose] };
}

function makeFallbackDecor(kind: DecorKind, w: number, h: number): THREE.Object3D {
  const def = mapItemDef(kind);
  const sx = (w || def?.defaultW || 48) * PX;
  const sz = (h || def?.defaultH || 48) * PX;
  if (kind.startsWith('tree') || kind === 'grove' || kind === 'forest') return makeTree(sx, kind === 'grove');
  if (kind.includes('rock') || kind === 'mountain') return makeRock(sx, kind === 'mountain' || kind === 'rock_big');
  if (kind.startsWith('flower') || kind === 'grass' || kind === 'nature_gift') return makeFlower(sx, kind);
  if (kind === 'manor' || kind === 'village' || kind === 'catbed') return makeHouse(sx, sz);
  if (kind === 'bridge') return makeBridge(sx, sz);
  if (kind === 'pool' || kind === 'lake' || kind === 'stream' || kind === 'river') return makeWater(sx, sz, kind);
  if (kind === 'fish_rack' || kind === 'fishstall' || kind === 'sign') return makeCrateLike(sx);
  return makeRock(sx, false);
}

function makeTree(size: number, grove: boolean) {
  const g = new THREE.Group();
  const spots = grove
    ? [
        [0, 0, 1],
        [-size * 0.45, size * 0.2, 0.78],
        [size * 0.4, -size * 0.15, 0.85],
      ]
    : [[0, 0, 1]];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8d5a3c, roughness: 0.85 });
  const leafA = new THREE.MeshStandardMaterial({ color: 0x4fa046, roughness: 0.7 });
  const leafB = new THREE.MeshStandardMaterial({ color: 0x3d7a32, roughness: 0.72 });
  for (const [x, z, s] of spots) {
    const sc = s * Math.max(0.7, size / 5);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.8, 7), trunkMat);
    trunk.position.set(x, 0.9 * sc, z);
    trunk.scale.setScalar(sc);
    trunk.castShadow = true;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.4, 7), s > 0.9 ? leafA : leafB);
    crown.position.set(x, 2.4 * sc, z);
    crown.scale.setScalar(sc);
    crown.castShadow = true;
    g.add(trunk, crown);
  }
  return g;
}

function makeRock(size: number, big: boolean) {
  const mesh = new THREE.Mesh(
    new THREE.DodecahedronGeometry(big ? 1.1 : 0.65, 0),
    new THREE.MeshStandardMaterial({ color: 0x9aa392, roughness: 0.95 }),
  );
  const s = Math.max(0.6, size / 4);
  mesh.scale.set(s, s * (big ? 1.1 : 0.7), s);
  mesh.position.y = 0.28 * s * (big ? 1.1 : 0.7);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeFlower(size: number, kind: string) {
  const g = new THREE.Group();
  const hue = kind.includes('2') ? 0xff8fab : kind.includes('3') ? 0xffcc66 : 0xff6b8a;
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 0.7, 6),
    new THREE.MeshStandardMaterial({ color: 0x5cb85c, roughness: 0.7 }),
  );
  stem.position.y = 0.35;
  const bloom = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 6),
    new THREE.MeshStandardMaterial({ color: hue, roughness: 0.5 }),
  );
  bloom.position.y = 0.75;
  bloom.castShadow = true;
  g.add(stem, bloom);
  g.scale.setScalar(Math.max(0.7, size / 3));
  return g;
}

function makeHouse(sx: number, sz: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.6, 2.1),
    new THREE.MeshStandardMaterial({ color: 0xe8d5b7, roughness: 0.7 }),
  );
  body.position.y = 0.8;
  body.castShadow = true;
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.9, 1.2, 4),
    new THREE.MeshStandardMaterial({ color: 0xc45c4a, roughness: 0.65 }),
  );
  roof.position.y = 2.05;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(body, roof);
  g.scale.set(Math.max(0.8, sx / 6), Math.max(0.8, sx / 6), Math.max(0.8, sz / 6));
  return g;
}

function makeBridge(sx: number, sz: number) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(3, sx), 0.28, Math.max(1.2, sz * 0.5)),
    new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.75 }),
  );
  mesh.position.y = 0.22;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeWater(sx: number, sz: number, kind: string) {
  const geo =
    kind === 'stream' || kind === 'river'
      ? new THREE.PlaneGeometry(Math.max(4, sx), Math.max(1.4, sz * 0.6))
      : new THREE.CircleGeometry(Math.max(2.2, sx * 0.45), 20);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0x5dade2, roughness: 0.25, metalness: 0.15 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.05;
  mesh.receiveShadow = true;
  return mesh;
}

function makeCrateLike(size: number) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 1.4, 0.5),
    new THREE.MeshStandardMaterial({ color: 0xc4a574, roughness: 0.7 }),
  );
  mesh.position.y = 0.7;
  mesh.castShadow = true;
  mesh.scale.setScalar(Math.max(0.7, size / 5));
  return mesh;
}
