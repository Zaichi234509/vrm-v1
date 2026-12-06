import { describe, expect, it } from 'vitest';
import { VrmGestureController } from '../vrmGestureController';

describe('VrmGestureController', () => {
  it('starts idle, plays a gesture and returns to idle when it ends', () => {
    const c = new VrmGestureController();
    expect(c.state(0).type).toBe('idle');
    c.start('dance', 1);
    expect(c.state(2).type).toBe('dance');
    expect(c.state(5).type).toBe('idle');
  });
  it('allows equal or higher priority interruption but rejects lower priority', () => {
    const c = new VrmGestureController();
    expect(c.start('samba', 0, 2)).toBe(true);
    expect(c.start('wave', 1, 1)).toBe(false);
    expect(c.state(1).type).toBe('samba');
    expect(c.start('cheer', 2, 2)).toBe(true);
    expect(c.state(2).type).toBe('cheer');
    expect(c.start('think', 2.1, 3)).toBe(true);
    expect(c.state(2.1).type).toBe('think');
  });
  it('cancels immediately and ignores unsupported gesture names safely', () => {
    const c = new VrmGestureController();
    c.start('wave', 0);
    expect(c.start('missing' as never, 0.1)).toBe(false);
    c.cancel();
    expect(c.state(0.2).type).toBe('idle');
  });
});

describe('additional character gestures', () => {
  it.each(['shake', 'point'] as const)('can start and finish %s', (name) => {
    const c = new VrmGestureController();
    expect(c.start(name, 0)).toBe(true);
    expect(c.state(0.5).type).toBe(name);
    expect(c.state(10).type).toBe('idle');
  });
});

describe('named gesture priorities', () => {
  it('preserves explicit moves over context and provider moves, then accepts them after expiry', async () => {
    const { GESTURE_PRIORITY } = await import('../vrmGestureController');
    const c = new VrmGestureController();
    c.start('nod', 0, GESTURE_PRIORITY.context);
    expect(c.start('wave', 0.2, GESTURE_PRIORITY.provider)).toBe(false);
    expect(c.start('cheer', 0.3, GESTURE_PRIORITY.user)).toBe(true);
    expect(c.start('think', 0.4, GESTURE_PRIORITY.context)).toBe(false);
    expect(c.state(0.4).type).toBe('cheer');
    expect(c.start('dance', 4, GESTURE_PRIORITY.provider)).toBe(true);
  });
});
