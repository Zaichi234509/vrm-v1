import type { HuTaoGesture } from '../../types';

export const GESTURE_DURATIONS: Record<HuTaoGesture, number> = {
  idle: 0,
  wave: 2.3,
  nod: 1.8,
  shake: 1.8,
  point: 2.3,
  spooky: 2.7,
  bow: 2.4,
  think: 2.6,
  jump: 1.65,
  twirl: 2.3,
  dance: 4.0,
  shrug: 2.1,
  cheer: 2.8,
  bashful: 3.4,
  catwalk: 5.2,
  walk: 4.2,
  'wave-dance': 5.4,
  samba: 5.8,
};

export const GESTURE_PRIORITY = { idle: 10, thinking: 20, provider: 60, context: 80, user: 100 } as const;

/** One active choreography at a time. Equal priority replaces; lower priority is rejected. */
export class VrmGestureController {
  private active: { type: HuTaoGesture; start: number; priority: number } | null = null;

  start(type: HuTaoGesture, now: number, priority = 0): boolean {
    if (!Object.prototype.hasOwnProperty.call(GESTURE_DURATIONS, type)) return false;
    if (type === 'idle') { this.cancel(); return true; }
    if (this.state(now).type !== 'idle' && this.active && priority < this.active.priority) return false;
    this.active = { type, start: now, priority };
    return true;
  }

  cancel(): void { this.active = null; }

  state(now: number): { type: HuTaoGesture; elapsed: number; duration: number } {
    if (!this.active) return { type: 'idle', elapsed: 0, duration: 0 };
    const duration = GESTURE_DURATIONS[this.active.type];
    const elapsed = Math.max(0, now - this.active.start);
    if (elapsed >= duration) { this.active = null; return { type: 'idle', elapsed: 0, duration: 0 }; }
    return { type: this.active.type, elapsed, duration };
  }
}
