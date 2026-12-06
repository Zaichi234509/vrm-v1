import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('bundled VRM asset metadata (no renderer)', () => {
  it('points the public URL at the existing model and has a humanoid rig and face presets', () => {
    expect(realpathSync(resolve('public/hutao.vrm'))).toBe(realpathSync(resolve('2420468417666751926.vrm')));
    const bytes = readFileSync(resolve('public/hutao.vrm'));
    expect(bytes.readUInt32LE(0)).toBe(0x46546c67); // GLB magic
    const length = bytes.readUInt32LE(12);
    const model = JSON.parse(bytes.subarray(20, 20 + length).toString('utf8').trim());
    const vrm = model.extensions.VRM;
    expect(vrm).toBeTruthy();
    const bones = vrm.humanoid.humanBones.map((bone: { bone: string }) => bone.bone);
    expect(bones).toEqual(expect.arrayContaining(['hips', 'spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg']));
    const groups = vrm.blendShapeMaster.blendShapeGroups;
    expect(groups.map((g: { presetName: string }) => g.presetName)).toEqual(expect.arrayContaining(['a', 'i', 'u', 'e', 'o', 'blink', 'joy', 'fun', 'angry', 'sorrow']));
    expect(groups.map((g: { name: string }) => g.name)).toContain('Surprised');
    expect(model.animations ?? []).toHaveLength(0);
  });
});
