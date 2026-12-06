import type { HuTaoEmotion } from '../../types';

/** Small interface permits a VRM expression manager or a test double. */
interface Expressions {
  getExpression(name: string): unknown | null;
  setValue(name: string, value: number): void;
}

/** Smooth emotion blending and approximate speech mouth movement, not phoneme lip sync. */
export class VrmExpressionController {
  private weights: Record<string, number> = {
    happy: 0, relaxed: 0, angry: 0, sad: 0, Surprised: 0, surprised: 0,
  };
  private nextBlink = 2;
  private blinkStart = -1;

  update(manager: Expressions | null | undefined, emotion: HuTaoEmotion, talking: boolean, elapsed: number, dt: number, forceBlink = false): void {
    if (!manager) return;
    const targets: Record<string, number> = {
      happy: emotion === 'happy' ? 0.92 : 0,
      relaxed: emotion === 'playful' ? 0.95 : 0,
      angry: emotion === 'angry' ? 0.85 : 0,
      sad: emotion === 'sad' ? 0.85 : 0,
      Surprised: emotion === 'surprised' ? 0.9 : 0,
      surprised: emotion === 'surprised' ? 0.9 : 0,
    };
    const set = (name: string, value: number) => {
      if (manager.getExpression(name)) manager.setValue(name, value);
    };
    for (const key of Object.keys(this.weights)) {
      this.weights[key] += ((targets[key] ?? 0) - this.weights[key]) * (1 - Math.exp(-8 * Math.max(0, dt)));
      set(key, this.weights[key]);
    }
    if (elapsed >= this.nextBlink) {
      this.blinkStart = elapsed;
      this.nextBlink = elapsed + 4;
    }
    const progress = (elapsed - this.blinkStart) / 0.14;
    const blink = this.blinkStart >= 0 && progress >= 0 && progress <= 1 ? Math.sin(progress * Math.PI) : 0;
    set('blink', forceBlink ? 1 : this.weights.happy > 0.55 ? 0 : blink);
    set('aa', talking ? Math.max(0, Math.sin(elapsed * 14.5)) * 0.65 : 0);
    set('oh', talking ? Math.max(0, Math.sin(elapsed * 9.3 + 1.4)) * 0.42 : 0);
    set('ih', talking ? Math.max(0, Math.sin(elapsed * 11.7 + 2.8)) * 0.3 : 0);
  }
}
