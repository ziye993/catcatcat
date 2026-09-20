/// <reference types="vite/client" />

declare module 'three';
declare module 'three/addons/loaders/GLTFLoader.js';
declare module 'three/addons/utils/SkeletonUtils.js';

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
  readonly VITE_SOCKET_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
