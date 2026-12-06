import { describe, expect, it, vi } from 'vitest';
import { VrmExpressionController } from '../vrmExpressionController';

function manager(names: string[]) {
  const values = new Map<string, number>();
  return {
    values,
    getExpression: vi.fn((name: string) => names.includes(name) ? {} : null),
    setValue: vi.fn((name: string, value: number) => { values.set(name, value); }),
  };
}

describe('VrmExpressionController', () => {
  it('smoothly transitions supported emotions and skips missing expressions', () => {
    const ctrl = new VrmExpressionController();
    const m = manager(['happy', 'blink']);
    ctrl.update(m, 'happy', false, 0, 0.1);
    expect(m.values.get('happy')).toBeGreaterThan(0);
    expect(m.values.get('happy')).toBeLessThan(0.92);
    expect(m.setValue).not.toHaveBeenCalledWith('angry', expect.anything());
    ctrl.update(m, 'neutral', false, 0.2, 0.5);
    expect(m.values.get('happy')).toBeLessThan(0.1);
    expect(() => ctrl.update(null, 'sad', true, 1, 0.1)).not.toThrow();
  });
  it('drives available mouth shapes while speaking and closes them on interruption', () => {
    const ctrl = new VrmExpressionController();
    const m = manager(['aa', 'ih', 'oh']);
    ctrl.update(m, 'playful', true, 0.1, 0.1);
    expect([...m.values.values()].some((v) => v > 0)).toBe(true);
    ctrl.update(m, 'playful', false, 0.2, 0.1);
    expect(m.values.get('aa')).toBe(0);
    expect(m.values.get('ih')).toBe(0);
    expect(m.values.get('oh')).toBe(0);
  });
  it('supports a custom Surprised expression and natural blink', () => {
    const ctrl = new VrmExpressionController();
    const m = manager(['Surprised', 'blink']);
    ctrl.update(m, 'surprised', false, 2, 0.1);
    ctrl.update(m, 'surprised', false, 2.07, 0.1);
    expect(m.values.get('Surprised')).toBeGreaterThan(0);
    expect(m.values.get('blink')).toBeGreaterThan(0.9);
  });
});

it('allows a manual blink override and releases it without changing normal automatic blinking', () => {
  const ctrl = new VrmExpressionController();
  const m = manager(['blink', 'happy']);
  ctrl.update(m, 'happy', false, 0, 0.2, true);
  expect(m.values.get('blink')).toBe(1);
  ctrl.update(m, 'neutral', false, 0.1, 0.2, false);
  expect(m.values.get('blink')).toBe(0);
});
