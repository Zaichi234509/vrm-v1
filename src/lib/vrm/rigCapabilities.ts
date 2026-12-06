import type { VRMHumanBoneName } from '@pixiv/three-vrm';
import type { HuTaoGesture } from '../../types';

type Humanoid = { getNormalizedBoneNode(name: VRMHumanBoneName): unknown };
type Bone = 'hips' | 'spine' | 'head' | 'leftUpperArm' | 'rightUpperArm' | 'rightLowerArm' | 'leftUpperLeg' | 'rightUpperLeg';
export type RigCapabilities = Record<Bone, boolean>;
const BONES: Bone[] = ['hips', 'spine', 'head', 'leftUpperArm', 'rightUpperArm', 'rightLowerArm', 'leftUpperLeg', 'rightUpperLeg'];

/** Conservative minimum bones, not a guarantee of visually correct articulation. */
const REQUIRED: Record<HuTaoGesture, Bone[]> = {
  idle: [], wave: ['rightUpperArm', 'rightLowerArm'], nod: ['head'], shake: ['head'],
  point: ['rightUpperArm', 'rightLowerArm'], spooky: ['leftUpperArm', 'rightUpperArm'],
  bow: ['spine'], think: ['head', 'rightUpperArm', 'rightLowerArm'],
  jump: ['hips', 'leftUpperLeg', 'rightUpperLeg'], twirl: ['hips'],
  dance: ['hips', 'spine', 'leftUpperLeg', 'rightUpperLeg'],
  shrug: ['leftUpperArm', 'rightUpperArm'], cheer: ['leftUpperArm', 'rightUpperArm'],
  bashful: ['head', 'leftUpperArm', 'rightUpperArm'],
  catwalk: ['hips', 'leftUpperLeg', 'rightUpperLeg'], walk: ['hips', 'leftUpperLeg', 'rightUpperLeg'],
  'wave-dance': ['leftUpperArm', 'rightUpperArm'],
  samba: ['hips', 'spine', 'leftUpperLeg', 'rightUpperLeg'],
};

export function inspectRig(humanoid: Humanoid | null | undefined): RigCapabilities {
  return Object.fromEntries(BONES.map((bone) => [bone, Boolean(humanoid?.getNormalizedBoneNode(bone))])) as RigCapabilities;
}

export function supportsGesture(rig: RigCapabilities, gesture: HuTaoGesture): boolean {
  const required = REQUIRED[gesture];
  return Array.isArray(required) && required.every((bone) => rig[bone]);
}
