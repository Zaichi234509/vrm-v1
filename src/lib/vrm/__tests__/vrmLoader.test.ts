import { describe, it, expect, vi } from 'vitest';
import { loadVrmModel, type VrmLoadResult } from '../vrmLoader';

function harness() {
  let success!: (asset: VrmLoadResult) => void;
  let progress!: (event: ProgressEvent) => void;
  let failure!: (error: unknown) => void;
  const loader = { load: vi.fn((_url: string, ok: typeof success, prog: typeof progress, err: typeof failure) => { success = ok; progress = prog; failure = err; }) };
  const onLoad = vi.fn(); const onProgress = vi.fn(); const onError = vi.fn(); const dispose = vi.fn();
  const cancel = loadVrmModel(loader, '/hutao.vrm', { onLoad, onProgress, onError, dispose });
  return { success: (v: VrmLoadResult) => success(v), progress: (e: ProgressEvent) => progress(e), failure: (e: unknown) => failure(e), onLoad, onProgress, onError, dispose, cancel };
}

describe('loadVrmModel', () => {
  it('delivers a valid VRM and progress to the owner', () => {
    const h = harness();
    const asset = { scene: {}, userData: { vrm: {} } } as unknown as VrmLoadResult;
    h.progress({ loaded: 1, total: 2 } as ProgressEvent);
    h.success(asset);
    expect(h.onProgress).toHaveBeenCalledOnce();
    expect(h.onLoad).toHaveBeenCalledWith(asset, asset.userData.vrm);
    expect(h.dispose).not.toHaveBeenCalled();
  });
  it('reports errors and disposes files without VRM metadata', () => {
    const h = harness();
    const asset = { scene: {}, userData: {} } as unknown as VrmLoadResult;
    h.success(asset);
    expect(h.onError).toHaveBeenCalledOnce();
    expect(h.onLoad).not.toHaveBeenCalled();
    expect(h.dispose).toHaveBeenCalledWith(asset.scene);
    const other = harness();
    other.failure(new Error('network failed'));
    expect(other.onError).toHaveBeenCalledOnce();
  });
  it('disposes a late load after cancellation and ignores late progress/errors', () => {
    const h = harness();
    const asset = { scene: {}, userData: { vrm: {} } } as unknown as VrmLoadResult;
    h.cancel();
    h.progress({ loaded: 1, total: 2 } as ProgressEvent);
    h.failure(new Error('late'));
    h.success(asset);
    expect(h.dispose).toHaveBeenCalledWith(asset.scene);
    expect(h.onLoad).not.toHaveBeenCalled();
    expect(h.onProgress).not.toHaveBeenCalled();
    expect(h.onError).not.toHaveBeenCalled();
  });
  it('reports and disposes a VRM if stage setup throws during an asynchronous load', () => {
    const h = harness();
    const asset = { scene: {}, userData: { vrm: {} } } as unknown as VrmLoadResult;
    h.onLoad.mockImplementation(() => { throw new Error('setup failed'); });
    expect(() => h.success(asset)).not.toThrow();
    expect(h.dispose).toHaveBeenCalledWith(asset.scene);
    expect(h.onError).toHaveBeenCalledOnce();
  });

});
