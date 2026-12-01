import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function HeroModelPreview({ src }: { src: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el || !src) return;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    el.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xfff7e8, 0x8d7568, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(-3, 5, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffb06a, 1.2);
    rim.position.set(4, 2, -3);
    scene.add(rim);

    let mixer: InstanceType<typeof THREE.AnimationMixer> | null = null;
    let model: InstanceType<typeof THREE.Object3D> | null = null;
    let disposed = false;
    let modelSize: InstanceType<typeof THREE.Vector3> | null = null;
    let raf = 0;
    const clock = new THREE.Clock();

    const fitCamera = () => {
      if (!modelSize) return;
      const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.max(modelSize.y, modelSize.x / camera.aspect) / (2 * tangent) * 1.13 + modelSize.z / 2;
      camera.far = Math.max(100, distance * 4);
      camera.position.set(0, modelSize.y * 0.025, distance);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    };

    const release = (object: InstanceType<typeof THREE.Object3D>) => {
      object.traverse((child) => {
        const node = child as THREE.Mesh;
        node.geometry?.dispose();
        const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
        materials.forEach((material: any) => {
          Object.values(material).forEach((value: any) => { if (value?.isTexture) value.dispose(); });
          material.dispose();
        });
      });
    };

    const resize = () => {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fitCamera();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    new GLTFLoader().load(src, (gltf: { scene: InstanceType<typeof THREE.Group>; animations: Array<InstanceType<typeof THREE.AnimationClip>> }) => {
      if (disposed) { release(gltf.scene); return; }
      // The exported file may also contain the artist's reference meshes.
      // Only show the actual game-ready cat root when it is present.
      const authoredRoot = gltf.scene.getObjectByName('CAT_IDLE_ROOT');
      model = authoredRoot ?? gltf.scene;
      if (authoredRoot) authoredRoot.removeFromParent();
      scene.add(model);
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      modelSize = box.getSize(new THREE.Vector3());
      model.position.sub(center);
      fitCamera();
      mixer = new THREE.AnimationMixer(model);
      const idle = gltf.animations.find((clip) => /idle/i.test(clip.name)) ?? gltf.animations[0];
      if (idle) mixer.clipAction(idle).play();
    });

    const frame = () => {
      mixer?.update(Math.min(clock.getDelta(), 0.05));
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    frame();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      mixer?.stopAllAction();
      if (model) { scene.remove(model); release(model); }
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [src]);

  return <div className="hero-select__model" ref={host} aria-label="角色 3D 待机模型" />;
}
