import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Object3D } from 'three';
import type { VRM } from '@pixiv/three-vrm';

export type VrmLoadResult = GLTF;

/** Ignore callbacks after unmount and release assets that complete after cancellation. */
export function loadVrmModel(
  loader: Pick<GLTFLoader, 'load'>,
  url: string,
  callbacks: {
    onLoad: (gltf: GLTF, vrm: VRM) => void;
    onProgress: (event: ProgressEvent) => void;
    onError: (error: unknown) => void;
    dispose: (scene: Object3D) => void;
  },
): () => void {
  let cancelled = false;
  try {
    loader.load(url, (gltf) => {
      if (cancelled) { callbacks.dispose(gltf.scene); return; }
      const vrm = gltf.userData.vrm as VRM | undefined;
      if (!vrm) {
        callbacks.dispose(gltf.scene);
        callbacks.onError(new Error('File loaded, but no VRM metadata was found.'));
        return;
      }
      try { callbacks.onLoad(gltf, vrm); } catch (error) {
        callbacks.dispose(gltf.scene);
        callbacks.onError(error);
      }
    }, (event) => { if (!cancelled) callbacks.onProgress(event); },
    (error) => { if (!cancelled) callbacks.onError(error); });
  } catch (error) {
    if (!cancelled) callbacks.onError(error);
  }
  return () => { cancelled = true; };
}
