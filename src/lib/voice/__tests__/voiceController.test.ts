import { describe, expect, it, vi } from 'vitest';
import { VoiceController } from '../voiceController';

function setup() {
  const utterances: SpeechSynthesisUtterance[] = [];
  const synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: vi.fn(() => []) } as unknown as SpeechSynthesis;
  const events = vi.fn();
  const create = (text: string) => {
    const utterance = { text, lang: '', pitch: 1, rate: 1, voice: null, onstart: null, onend: null, onerror: null } as unknown as SpeechSynthesisUtterance;
    utterances.push(utterance);
    return utterance;
  };
  return { controller: new VoiceController(synth, create, events), synth, utterances, events };
}

describe('VoiceController', () => {
  it('speaks a completed message once and tracks start and completion', () => {
    const { controller, synth, utterances, events } = setup();
    expect(controller.speak('message-1', 'Hello there!')).toBe(true);
    expect(controller.speak('message-1', 'Hello there!')).toBe(false);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(utterances[0].text).toBe('Hello there!');
    utterances[0].onstart?.({} as SpeechSynthesisEvent);
    expect(events).toHaveBeenLastCalledWith(true);
    utterances[0].onend?.({} as SpeechSynthesisEvent);
    expect(events).toHaveBeenLastCalledWith(false);
  });
  it('interrupts old speech, ignoring stale callbacks', () => {
    const { controller, synth, utterances, events } = setup();
    controller.speak('1', 'First');
    utterances[0].onstart?.({} as SpeechSynthesisEvent);
    controller.speak('2', 'Second');
    utterances[1].onstart?.({} as SpeechSynthesisEvent);
    utterances[0].onend?.({} as SpeechSynthesisEvent);
    expect(events).toHaveBeenLastCalledWith(true);
    controller.stop();
    expect(synth.cancel).toHaveBeenCalled();
    expect(events).toHaveBeenLastCalledWith(false);
    utterances[1].onstart?.({} as SpeechSynthesisEvent);
    expect(events).toHaveBeenLastCalledWith(false);
  });
  it('works with no voices and gracefully handles synthesis errors', () => {
    const { controller, utterances, events } = setup();
    expect(controller.speak('1', 'Hello')).toBe(true);
    expect(utterances[0].voice).toBeNull();
    utterances[0].onstart?.({} as SpeechSynthesisEvent);
    utterances[0].onerror?.({} as SpeechSynthesisErrorEvent);
    expect(events).toHaveBeenLastCalledWith(false);
  });
  it('ignores empty messages, absent API and exceptions', () => {
    const { controller, synth } = setup();
    expect(controller.speak('empty', ' ')).toBe(false);
    vi.mocked(synth.speak).mockImplementation(() => { throw new Error('not available'); });
    expect(controller.speak('err', 'Hello')).toBe(false);
    const missing = new VoiceController(null, null, () => {});
    expect(missing.available).toBe(false);
    expect(missing.speak('x', 'Hello')).toBe(false);
    expect(() => missing.stop()).not.toThrow();
  });
  it('chooses an English voice when available and prefers a named feminine voice', () => {
    const { controller, synth, utterances } = setup();
    const voices = [{ name: 'English One', lang: 'en-GB' }, { name: 'Samantha', lang: 'en-US' }] as SpeechSynthesisVoice[];
    vi.mocked(synth.getVoices).mockReturnValue(voices);
    controller.speak('1', 'Hello');
    expect(utterances[0].voice).toBe(voices[1]);
  });
});
