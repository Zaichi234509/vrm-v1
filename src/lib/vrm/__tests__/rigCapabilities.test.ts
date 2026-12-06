import { describe, expect, it, vi } from 'vitest';
import { inspectRig, supportsGesture } from '../rigCapabilities';

describe('rig capability inspection', () => {
  it('handles a missing humanoid and refuses movements without required bones', () => {
    const rig = inspectRig(null);
    expect(supportsGesture(rig, 'idle')).toBe(true);
    expect(supportsGesture(rig, 'wave')).toBe(false);
    expect(supportsGesture(rig, 'dance')).toBe(false);
  });
  it('permits head-only gestures when arms or legs are absent', () => {
    const humanoid = { getNormalizedBoneNode: vi.fn((bone: string) => bone === 'head' ? {} : null) };
    const rig = inspectRig(humanoid);
    expect(supportsGesture(rig, 'nod')).toBe(true);
    expect(supportsGesture(rig, 'shake')).toBe(true);
    expect(supportsGesture(rig, 'wave')).toBe(false);
    expect(supportsGesture(rig, 'walk')).toBe(false);
  });
  it('permits arm and leg gestures on a complete rig and handles unknown gestures', () => {
    const rig = inspectRig({ getNormalizedBoneNode: () => ({}) });
    for (const gesture of ['wave', 'cheer', 'samba', 'walk', 'think'] as const) expect(supportsGesture(rig, gesture)).toBe(true);
    expect(supportsGesture(rig, 'unknown' as never)).toBe(false);
  });
});
