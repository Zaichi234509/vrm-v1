// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const fakes = { renderers: [] as any[], loaders: [] as any[], observers: [] as any[], deepDispose: vi.fn() };
vi.doMock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>();
  class Renderer {
    domElement = document.createElement('canvas');
    capabilities = { getMaxAnisotropy: () => 1 };
    setPixelRatio = vi.fn(); setSize = vi.fn(); setAnimationLoop = vi.fn();
    render = vi.fn(); dispose = vi.fn(); forceContextLoss = vi.fn();
    constructor() { fakes.renderers.push(this); }
  }
  class TextureLoader { load() { return new actual.Texture(); } }
  return { ...actual, WebGLRenderer: Renderer, TextureLoader };
});
vi.doMock('three/examples/jsm/controls/OrbitControls.js', () => ({
  OrbitControls: class {
    target = { x: 0, y: 0, z: 0, copy() { return this; }, lerp() { return this; }, distanceTo() { return 0; } };
    update() {} addEventListener() {} removeEventListener() {} dispose() {}
  },
}));
vi.doMock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    constructor() { fakes.loaders.push(this); }
    register() { return this; }
    load(_url: string, success: Function, progress: Function, error: Function) { Object.assign(this, { success, progress, error }); }
  },
}));
let THREE: typeof import('three');
let VRMUtils: typeof import('@pixiv/three-vrm').VRMUtils;
let VrmStage: typeof import('../VrmStage').VrmStage;

const props = { vrmUrl: '/hutao.vrm', emotion: 'neutral', gesture: 'idle', gestureTrigger: 1, isTalking: false, isThinking: false, cameraPreset: 'upper' } as const;
beforeEach(async () => {
  THREE = await import('three');
  ({ VRMUtils } = await import('@pixiv/three-vrm'));
  ({ VrmStage } = await import('../VrmStage'));
  fakes.renderers.length = 0; fakes.loaders.length = 0; fakes.observers.length = 0; fakes.deepDispose = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(VRMUtils, 'deepDispose').mockImplementation(fakes.deepDispose);
  vi.spyOn(VRMUtils, 'removeUnnecessaryVertices').mockImplementation(() => {});
  vi.spyOn(VRMUtils, 'combineSkeletons').mockImplementation(() => {});
  vi.spyOn(VRMUtils, 'rotateVRM0').mockImplementation(() => {});
  vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); constructor() { fakes.observers.push(this); } });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('VrmStage lifecycle with mocked renderer', () => {
  it('stops the one render loop, disconnects and disposes on remount; late load cannot update old stage', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { rerender, unmount } = render(<VrmStage {...props} />);
    expect(fakes.renderers).toHaveLength(1);
    expect(fakes.renderers[0].setAnimationLoop).toHaveBeenCalledTimes(1);
    const oldLoader = fakes.loaders[0];
    rerender(<VrmStage {...props} vrmUrl="/second.vrm" />);
    expect(fakes.renderers).toHaveLength(2);
    expect(fakes.renderers[0].setAnimationLoop).toHaveBeenLastCalledWith(null);
    expect(fakes.renderers[0].dispose).toHaveBeenCalledOnce();
    expect(fakes.observers[0].disconnect).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledWith('pointermove', expect.any(Function));
    const scene = new THREE.Group();
    act(() => oldLoader.success({ scene, userData: { vrm: {} } }));
    expect(fakes.deepDispose).toHaveBeenCalledWith(scene);
    expect(screen.getByText('Summoning Director Hu Tao…')).toBeTruthy();
    expect(fakes.renderers[1].setAnimationLoop).toHaveBeenCalledTimes(1);
    unmount();
    expect(fakes.renderers[1].setAnimationLoop).toHaveBeenLastCalledWith(null);
    expect(fakes.renderers[1].dispose).toHaveBeenCalledOnce();
    expect(fakes.observers[1].disconnect).toHaveBeenCalledOnce();
  });
  it('shows load failure and disposes a successfully loaded model on unmount', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = render(<VrmStage {...props} />);
    act(() => fakes.loaders[0].error(new Error('missing')));
    expect(screen.getByText(/Could not load Hu Tao VRM model/)).toBeTruthy();
    unmount();
    const view = render(<VrmStage {...props} />);
    const scene = new THREE.Group();
    const humanoid = { getNormalizedBoneNode: () => null };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    act(() => fakes.loaders[1].success({ scene, userData: { vrm: { scene, humanoid } } }));
    expect(screen.getByText(/missing key bones/)).toBeTruthy();
    view.unmount();
    expect(fakes.deepDispose).toHaveBeenCalledWith(scene);
  });
  it('rejects a gesture with missing bones without crashing the animation frame', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const view = render(<VrmStage {...props} gesture="wave" />);
    const scene = new THREE.Group();
    const head = new THREE.Object3D();
    scene.add(head);
    const humanoid = { getNormalizedBoneNode: (name: string) => name === 'head' ? head : null };
    act(() => fakes.loaders[0].success({ scene, userData: { vrm: { scene, humanoid, update: vi.fn() } } }));
    const frame = fakes.renderers[0].setAnimationLoop.mock.calls[0][0];
    expect(() => act(() => frame())).not.toThrow();
    expect(screen.getByText(/cannot perform wave/)).toBeTruthy();
    view.unmount();
  });

  it('passes priority through the real stage and does not interrupt a higher-priority gesture', async () => {
    const { VrmGestureController, GESTURE_PRIORITY } = await import('../../lib/vrm/vrmGestureController');
    const start = vi.spyOn(VrmGestureController.prototype, 'start');
    const view = render(<VrmStage {...props} gesture="cheer" gesturePriority={GESTURE_PRIORITY.user} />);
    expect(start).toHaveBeenLastCalledWith('cheer', expect.any(Number), GESTURE_PRIORITY.user);
    const controller = start.mock.contexts[0] as unknown as InstanceType<typeof VrmGestureController>;
    view.rerender(<VrmStage {...props} gesture="nod" gestureTrigger={2} gesturePriority={GESTURE_PRIORITY.provider} />);
    expect(start.mock.results.at(-1)?.value).toBe(false);
    expect(controller.state(performance.now() / 1000).type).toBe('cheer');
    view.unmount();
  });

  it('reports real stage lifecycle signals without claiming model visibility', () => {
    const report = vi.fn();
    const view = render(<VrmStage {...props} onDiagnostics={report} />);
    expect(report).toHaveBeenLastCalledWith(expect.objectContaining({ webgl: 'ready', model: 'loading', rendered: false }));
    const scene = new THREE.Group();
    const humanoid = { getNormalizedBoneNode: () => new THREE.Object3D() };
    act(() => fakes.loaders[0].success({ scene, userData: { vrm: { scene, humanoid, expressionManager: { expressionMap: { happy: {} } }, update: vi.fn() } } }));
    expect(report).toHaveBeenLastCalledWith(expect.objectContaining({ model: 'ready', humanoid: true, expressions: ['happy'], rendered: false }));
    // The fake renderer confirms only that a render call returns, not actual pixels.
    const frame = fakes.renderers[0].setAnimationLoop.mock.calls[0][0];
    // Expression controller needs the manager interface, just as in a real VRM.
    // No frame here: readiness and rendering are intentionally independent signals.
    expect(typeof frame).toBe('function');
    view.unmount();
  });

});
