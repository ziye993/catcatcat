import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { AssetContainer, InstantiatedEntries } from '@babylonjs/core/assetContainer';
import { MAP_WIDTH, MAP_HEIGHT } from './mapData';

const MODEL_URL = '/assets/cats/orange-cat/meshy-v1/beast-run.glb';
type CatInstance = { root: TransformNode; entries: InstantiatedEntries; running: boolean; marker: SVGGElement };

/** One shared GLB, with independent skeletons and playback for each map character. */
export function createCatModelLayer(scene: Scene, overlay: SVGSVGElement) {
  let disposed = false;
  let source: AssetContainer | undefined;
  let loading = false;
  let failed = false;
  const cats = new Map<string, CatInstance>();
  const load = async () => {
    loading = true;
    try {
      await import('@babylonjs/loaders/glTF');
      const container = await LoadAssetContainerAsync(MODEL_URL, scene);
      if (disposed) { container.dispose(); return; }
      source = container;
    } catch (error) {
      if (!disposed) console.error('Cat model failed to load; keeping sprite fallback.', error);
      failed = true;
    }
  };
  const release = (cat: CatInstance) => {
    cat.marker.removeAttribute('data-model-ready');
    cat.entries.dispose();
    cat.root.dispose();
  };
  const observer = scene.onBeforeRenderObservable.add(() => {
    const markers = overlay.querySelectorAll<SVGGElement>('[data-cat-id]');
    if (markers.length && !source && !loading && !failed) void load();
    if (!source) return;
    const active = new Set<string>();
    for (const marker of markers) {
      const id = marker.dataset.catId;
      if (!id) continue;
      active.add(id);
      let cat = cats.get(id);
      if (!cat) {
        const entries = source.instantiateModelsToScene(name => `cat-${id}-${name}`, false, { doNotInstantiate: true });
        const root = new TransformNode(`cat-${id}`, scene);
        root.scaling.setAll(.4);
        for (const node of entries.rootNodes) {
          node.parent = root;
          for (const mesh of node.getChildMeshes()) mesh.isPickable = false;
        }
        const idle = entries.animationGroups.find(group => /idle/i.test(group.name));
        if (idle) { idle.start(true); idle.pause(); idle.goToFrame(idle.from); }
        cat = { root, entries, running: false, marker };
        cats.set(id, cat);
      }
      if (cat.marker !== marker) cat.marker.removeAttribute('data-model-ready');
      cat.marker = marker;
      marker.dataset.modelReady = 'true';
      const x = Number(marker.dataset.worldX), y = Number(marker.dataset.worldY);
      cat.root.position.copyFromFloats((x - MAP_WIDTH / 2) / 100, .035, (MAP_HEIGHT / 2 - y) / 100);
      cat.root.rotation.y = Number(marker.dataset.worldAngle ?? 0) + Math.PI / 2;
      const running = marker.dataset.catAnimation === 'running';
      if (running !== cat.running) {
        for (const group of cat.entries.animationGroups) group.stop();
        const action = cat.entries.animationGroups.find(group => running ? /run/i.test(group.name) : /idle/i.test(group.name));
        if (action) {
          action.start(true);
          if (!running) { action.pause(); action.goToFrame(action.from); }
        }
        cat.running = running;
      }
    }
    for (const [id, cat] of cats) if (!active.has(id)) { release(cat); cats.delete(id); }
  });
  return () => {
    disposed = true;
    scene.onBeforeRenderObservable.remove(observer);
    cats.forEach(release); cats.clear();
    source?.dispose();
  };
}
