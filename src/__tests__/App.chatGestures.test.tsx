// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LocalAIEngine } from '../lib/localAiEngine';
import type { HuTaoEmotion, HuTaoGesture } from '../types';

const mocks = vi.hoisted(() => ({ chatStream: vi.fn(), unsubscribe: vi.fn() }));
vi.mock('../lib/localAiEngine', () => ({
  aiEngine: {
    getStatus: () => ({ state: 'ready', backend: 'cloud-free-api', provider: 'pollinations', modelLabel: 'Test provider', progress: 100, detail: 'Ready' }),
    getSettings: () => ({ provider: 'pollinations', modelByProvider: {}, apiKeys: {}, ollamaBaseUrl: '' }),
    getHarness: () => ({ enabled: true, lessons: [], lastRun: null, runs: 0 }),
    subscribe: () => mocks.unsubscribe,
    initialize: async () => {},
    chatStream: mocks.chatStream,
  },
}));
vi.mock('../components/VrmStage', () => ({
  VrmStage: ({ gesture, emotion, gestureTrigger, gesturePriority, isThinking, isTalking, animationsEnabled }: {
    gesture: HuTaoGesture; emotion: HuTaoEmotion; gestureTrigger: number; gesturePriority: number; isThinking: boolean; isTalking: boolean; animationsEnabled: boolean;
  }) => <div data-testid="vrm-stage" data-gesture={gesture} data-emotion={emotion}
    data-trigger={gestureTrigger} data-priority={gesturePriority} data-thinking={String(isThinking)} data-talking={String(isTalking)} data-animation={String(animationsEnabled)} />,
}));
vi.mock('../components/ApiSettingsModal', () => ({ ApiSettingsModal: () => null }));
vi.mock('../components/HarnessLabModal', () => ({ HarnessLabModal: () => null }));
vi.mock('../hooks/useMediaQuery', () => ({ useMediaQuery: (query: string) => query.includes('min-width: 1024px') }));

import App from '../App';

type Result = Awaited<ReturnType<LocalAIEngine['chatStream']>>;
const reply = (gesture: HuTaoGesture, emotion: HuTaoEmotion = 'playful', finalText = 'Samba has a lively rhythm.') : Result => ({
  finalText, emotion, gesture, backend: 'cloud-free-api', providerLabel: 'Mock provider',
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function stage() { return screen.getByTestId('vrm-stage'); }
function trigger() { return Number(stage().getAttribute('data-trigger')); }
function expectStage(gesture: HuTaoGesture, emotion: HuTaoEmotion) {
  expect(stage().getAttribute('data-gesture')).toBe(gesture);
  expect(stage().getAttribute('data-emotion')).toBe(emotion);
}

beforeEach(() => {
  localStorage.clear();
  mocks.chatStream.mockReset();
  mocks.unsubscribe.mockReset();
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Keep the provider pending to observe both the thinking state and the final stage props. */
async function startChat(text: string, enableVoice = false) {
  const pending = deferred<Result>();
  mocks.chatStream.mockImplementationOnce((_history, _prompt, _onChunk) => pending.promise);
  const user = userEvent.setup();
  render(<App />);
  const initialTrigger = trigger();
  if (enableVoice) await user.click(screen.getByRole('button', { name: 'Enable voice' }));
  const input = screen.getByPlaceholderText('Whisper to the Director…') as HTMLInputElement;
  await user.type(input, text);
  await user.click(screen.getByRole('button', { name: 'Send message' }));
  expect(screen.getByText(text)).toBeTruthy();
  expect(mocks.chatStream).toHaveBeenCalledTimes(1);
  const [history, prompt, onChunk] = mocks.chatStream.mock.calls[0];
  expect(prompt).toBe(text);
  expect(history).toEqual([expect.objectContaining({ role: 'assistant', id: 'welcome-msg' })]);
  expect(typeof onChunk).toBe('function');
  expect(input.disabled).toBe(true);
  expectStage('think', 'neutral');
  expect(stage().getAttribute('data-thinking')).toBe('true');
  const thinkingTrigger = trigger();
  expect(thinkingTrigger).toBeGreaterThan(initialTrigger);
  return { pending, input, thinkingTrigger, onChunk: onChunk as Parameters<LocalAIEngine['chatStream']>[2] };
}

async function finishChat(pending: ReturnType<typeof deferred<Result>>, result: Result,
  input: HTMLInputElement, thinkingTrigger: number, gesture: HuTaoGesture) {
  await act(async () => { pending.resolve(result); await pending.promise; });
  expect(screen.getByText(result.finalText)).toBeTruthy();
  expectStage(gesture, result.emotion);
  expect(stage().getAttribute('data-thinking')).toBe('false');
  expect(trigger()).toBeGreaterThan(thinkingTrigger);
  expect(input.disabled).toBe(false);
}

describe('App chat to stage gesture integration', () => {
  it.each(['dance', 'samba', 'wave-dance'] as const)(
    'suppresses provider %s during a samba information discussion', async (providerGesture) => {
      const { pending, input, thinkingTrigger } = await startChat('What is samba?');
      await finishChat(pending, reply(providerGesture), input, thinkingTrigger, 'nod');
    },
  );
  it('does not perform a described routine', async () => {
    const { pending, input, thinkingTrigger } = await startChat('Describe your dance routine.');
    await finishChat(pending, reply('dance', 'playful', 'I would start with a playful step.'), input, thinkingTrigger, 'nod');
  });
  it.each([
    ['Do your samba!', 'samba', 'nod'],
    ['Dance for me!', 'dance', 'nod'],
    ['Show me your dance moves!', 'dance', 'samba'],
    ["Let's dance together!", 'dance', 'nod'],
  ] as const)('prioritises the explicit request %s', async (text, gesture, providerGesture) => {
    const { pending, input, thinkingTrigger } = await startChat(text);
    await finishChat(pending, reply(providerGesture, 'happy', 'Here is my performance!'), input, thinkingTrigger, gesture);
    expect(stage().getAttribute('data-priority')).toBe('100');
  });
  it('prioritises a cheer when samba is discussed', async () => {
    const { pending, input, thinkingTrigger } = await startChat('Do a cheer for the crowd while we discuss samba.');
    await finishChat(pending, reply('samba', 'happy', 'A cheer for everyone!'), input, thinkingTrigger, 'cheer');
  });
  it.each([
    ['Hello!', 'wave', 'wave'],
    ['Can you wave?', 'wave', 'think'],
    ['Give me a little walk.', 'walk', 'nod'],
    ['Shake your head.', 'shake', 'nod'],
    ['Point over there.', 'point', 'nod'],
  ] as const)('keeps ordinary gesture behavior for %s', async (text, gesture, providerGesture) => {
    const { pending, input, thinkingTrigger } = await startChat(text);
    await finishChat(pending, reply(providerGesture, 'happy', 'A friendly response!'), input, thinkingTrigger, gesture);
  });
  it('retains the existing provider gesture policy for unrelated conversation', async () => {
    const { pending, input, thinkingTrigger } = await startChat('Tell me something interesting.');
    await finishChat(pending, reply('dance', 'happy', 'Here is something interesting!'), input, thinkingTrigger, 'dance');
    expect(stage().getAttribute('data-priority')).toBe('60');
  });
  it('shows streamed text then replaces it with one final message and stage update', async () => {
    const { pending, input, thinkingTrigger, onChunk } = await startChat('What is samba?');
    act(() => onChunk('A partial explanation', 'cloud-free-api'));
    expect(screen.getAllByText('A partial explanation')).toHaveLength(1);
    expectStage('think', 'neutral');
    expect(trigger()).toBe(thinkingTrigger);
    expect(input.disabled).toBe(true);
    await finishChat(pending, reply('samba', 'playful', 'A complete explanation.'), input, thinkingTrigger, 'nod');
    expect(screen.queryByText('A partial explanation')).toBeNull();
    expect(screen.getAllByText('A complete explanation.')).toHaveLength(1);
    expect(screen.getAllByText('What is samba?')).toHaveLength(1);
    expect(document.querySelectorAll('.talisman-bubble')).toHaveLength(2); // welcome + one response
  });
  it('handles provider failure without playing the requested dance', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { pending, input, thinkingTrigger } = await startChat('Do your samba!');
    await act(async () => { pending.reject(new Error('provider offline')); try { await pending.promise; } catch { /* App handles it too */ } });
    await waitFor(() => expect(screen.getByText('Aiya! A little spirit tangled my thoughts—try asking me one more time!')).toBeTruthy());
    expectStage('think', 'surprised');
    expect(trigger()).toBe(thinkingTrigger);
    expect(stage().getAttribute('data-thinking')).toBe('false');
    expect(input.disabled).toBe(false);
  });
});


describe('voice and chat integration', () => {
  function speechMock() {
    const spoken: SpeechSynthesisUtterance[] = [];
    class Utterance {
      lang = ''; pitch = 1; rate = 1; voice = null;
      onstart: ((event: SpeechSynthesisEvent) => void) | null = null;
      onend: ((event: SpeechSynthesisEvent) => void) | null = null;
      onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
      constructor(public text: string) {}
    }
    const synth = { speak: vi.fn((utterance: SpeechSynthesisUtterance) => spoken.push(utterance)), cancel: vi.fn(), getVoices: vi.fn(() => []) };
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    vi.stubGlobal('speechSynthesis', synth);
    return { synth, spoken };
  }
  it('speaks only the final response when enabled and stops mouth movement when stopped', async () => {
    const { synth, spoken } = speechMock();
    const { pending, input, thinkingTrigger, onChunk } = await startChat('What is samba?', true);
    act(() => onChunk('Partial', 'cloud-free-api'));
    expect(synth.speak).not.toHaveBeenCalled();
    await finishChat(pending, reply('samba', 'playful', 'Final spoken response.'), input, thinkingTrigger, 'nod');
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(spoken[0].text).toBe('Final spoken response.');
    act(() => spoken[0].onstart?.({} as SpeechSynthesisEvent));
    expect(stage().getAttribute('data-talking')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'Stop speaking' }));
    expect(synth.cancel).toHaveBeenCalled();
    expect(stage().getAttribute('data-talking')).toBe('false');
    act(() => spoken[0].onstart?.({} as SpeechSynthesisEvent));
    expect(stage().getAttribute('data-talking')).toBe('false');
  });
  it('does not speak when voice is disabled', async () => {
    const { synth } = speechMock();
    const { pending, input, thinkingTrigger } = await startChat('Do your samba!');
    await finishChat(pending, reply('nod', 'happy', 'A dance response.'), input, thinkingTrigger, 'samba');
    expect(synth.speak).not.toHaveBeenCalled();
  });
  it('does not trigger a requested gesture or speak a missing-key error', async () => {
    const { synth } = speechMock();
    const { pending, input, thinkingTrigger } = await startChat('Do your samba!', true);
    await act(async () => { pending.resolve({ ...reply('think', 'surprised', 'Please configure your API key.'), missingKeyPrompt: 'key' }); await pending.promise; });
    expect(screen.getByText('Please configure your API key.')).toBeTruthy();
    expectStage('think', 'surprised');
    expect(trigger()).toBeGreaterThan(thinkingTrigger);
    expect(synth.speak).not.toHaveBeenCalled();
    expect(input.disabled).toBe(false);
  });
  it('keeps voice independent from disabled character movement', async () => {
    const { synth, spoken } = speechMock();
    const { pending, input } = await startChat('Do your samba!', true);
    await userEvent.click(screen.getByRole('button', { name: 'Disable character animation' }));
    expect(stage().getAttribute('data-animation')).toBe('false');
    await act(async () => { pending.resolve(reply('nod', 'happy', 'Voice stays enabled.')); await pending.promise; });
    expect(input.disabled).toBe(false);
    expect(stage().getAttribute('data-animation')).toBe('false');
    expect(synth.speak).toHaveBeenCalledTimes(1);
    act(() => spoken[0].onstart?.({} as SpeechSynthesisEvent));
    expect(stage().getAttribute('data-talking')).toBe('true');
  });

  it('mutes while a response is pending and does not speak it later', async () => {
    const { synth } = speechMock();
    const { pending, input } = await startChat('Hello!', true);
    await userEvent.click(screen.getByRole('button', { name: 'Disable voice' }));
    await act(async () => { pending.resolve(reply('wave', 'happy', 'Muted answer.')); await pending.promise; });
    expect(input.disabled).toBe(false);
    expect(synth.speak).not.toHaveBeenCalled();
    expect(screen.getByText('Muted answer.')).toBeTruthy();
  });
  it('cancels speaking on unmount', async () => {
    const { synth } = speechMock();
    const { pending, input, thinkingTrigger } = await startChat('Hello!', true);
    await finishChat(pending, reply('wave', 'happy', 'Bye for now.'), input, thinkingTrigger, 'wave');
    const before = synth.cancel.mock.calls.length;
    cleanup();
    expect(synth.cancel.mock.calls.length).toBeGreaterThan(before);
  });
  it('keeps chat available when browser speech is unavailable', async () => {
    vi.stubGlobal('speechSynthesis', undefined);
    const { pending, input, thinkingTrigger } = await startChat('Hello!');
    expect((screen.getByRole('button', { name: 'Enable voice' }) as HTMLButtonElement).disabled).toBe(true);
    await finishChat(pending, reply('wave', 'happy', 'Hello without speech.'), input, thinkingTrigger, 'wave');
  });

});

describe('stop generating', () => {
  it('aborts streaming, ignores late updates, and allows a new message immediately', async () => {
    const first = await startChat('Do your samba!');
    const signal = mocks.chatStream.mock.calls[0][3] as AbortSignal;
    expect(signal).toBeInstanceOf(AbortSignal);
    act(() => first.onChunk('Partial unwanted answer', 'cloud-free-api'));
    expect(screen.getByText('Partial unwanted answer')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    expect(signal.aborted).toBe(true);
    expect(first.input.disabled).toBe(false);
    expect(screen.queryByText('Partial unwanted answer')).toBeNull();
    expect(screen.getByText(/Generation stopped/)).toBeTruthy();
    expectStage('idle', 'neutral');
    const stoppedTrigger = trigger();
    expect(stoppedTrigger).toBeGreaterThan(first.thinkingTrigger);
    const second = deferred<Result>();
    mocks.chatStream.mockImplementationOnce(() => second.promise);
    await userEvent.type(first.input, 'Hello again!');
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(mocks.chatStream).toHaveBeenCalledTimes(2);
    const secondTrigger = trigger();
    act(() => first.onChunk('Late partial', 'cloud-free-api'));
    await act(async () => { first.pending.resolve(reply('samba', 'happy', 'Late result')); await first.pending.promise; });
    expect(screen.queryByText('Late partial')).toBeNull();
    expect(screen.queryByText('Late result')).toBeNull();
    expect(trigger()).toBe(secondTrigger);
    expect(first.input.disabled).toBe(true);
    const history = mocks.chatStream.mock.calls[1][0] as Array<{ content: string; cancelled?: boolean }>;
    expect(history.some((m) => m.content === 'Do your samba!' && m.cancelled)).toBe(true);
    await act(async () => { second.resolve(reply('wave', 'happy', 'Hello again, friend!')); await second.promise; });
    expect(screen.getByText('Hello again, friend!')).toBeTruthy();
    expectStage('wave', 'happy');
  });
  it('aborts the active request when the component unmounts', async () => {
    const { pending, onChunk } = await startChat('Do your samba!');
    const signal = mocks.chatStream.mock.calls[0][3] as AbortSignal;
    cleanup();
    expect(signal.aborted).toBe(true);
    act(() => onChunk('Late after unmount', 'cloud-free-api'));
    await act(async () => { pending.resolve(reply('samba', 'happy', 'Too late.')); await pending.promise; });
    expect(screen.queryByText('Too late.')).toBeNull();
  });
  it('stop generating also cancels any speech without invoking provider failure', async () => {
    const synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: vi.fn(() => []) };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { pending } = await startChat('Hello!', true);
    const before = synth.cancel.mock.calls.length;
    await userEvent.click(screen.getByRole('button', { name: 'Stop generating' }));
    expect(synth.cancel.mock.calls.length).toBeGreaterThan(before);
    await act(async () => { pending.reject(new DOMException('Aborted', 'AbortError')); try { await pending.promise; } catch { /* expected */ } });
    expect(error).not.toHaveBeenCalled();
    expect(screen.queryByText(/little spirit tangled my thoughts/)).toBeNull();
  });
  it('stop speaking does not abort an active generation', async () => {
    const synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: vi.fn(() => []) };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    const { pending, input } = await startChat('Hello!', true);
    const signal = mocks.chatStream.mock.calls[0][3] as AbortSignal;
    await userEvent.click(screen.getByRole('button', { name: 'Stop speaking' }));
    expect(signal.aborted).toBe(false);
    expect(input.disabled).toBe(true);
    await act(async () => { pending.resolve(reply('wave', 'happy', 'Still generating.')); await pending.promise; });
    expect(screen.getByText('Still generating.')).toBeTruthy();
  });
});

describe('failed provider fallback', () => {
  it('shows the offline fallback without performing the failed request', async () => {
    const { pending, input, thinkingTrigger } = await startChat('Do your samba!');
    const fallback = { ...reply('samba', 'happy', 'Offline fallback is available.'), backend: 'built-in' as const, providerFailure: true };
    await act(async () => { pending.resolve(fallback); await pending.promise; });
    expect(screen.getByText('Offline fallback is available.')).toBeTruthy();
    expectStage('think', 'happy');
    expect(trigger()).toBeGreaterThan(thinkingTrigger);
    expect(input.disabled).toBe(false);
  });
});
