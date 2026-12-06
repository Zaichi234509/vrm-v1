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
  VrmStage: ({ gesture, emotion, gestureTrigger, isThinking }: {
    gesture: HuTaoGesture; emotion: HuTaoEmotion; gestureTrigger: number; isThinking: boolean;
  }) => <div data-testid="vrm-stage" data-gesture={gesture} data-emotion={emotion}
    data-trigger={gestureTrigger} data-thinking={String(isThinking)} />,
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
});

/** Keep the provider pending to observe both the thinking state and the final stage props. */
async function startChat(text: string) {
  const pending = deferred<Result>();
  mocks.chatStream.mockImplementationOnce((_history, _prompt, _onChunk) => pending.promise);
  const user = userEvent.setup();
  render(<App />);
  const initialTrigger = trigger();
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
  });
  it('prioritises a cheer when samba is discussed', async () => {
    const { pending, input, thinkingTrigger } = await startChat('Do a cheer for the crowd while we discuss samba.');
    await finishChat(pending, reply('samba', 'happy', 'A cheer for everyone!'), input, thinkingTrigger, 'cheer');
  });
  it.each([
    ['Hello!', 'wave', 'wave'],
    ['Can you wave?', 'wave', 'think'],
    ['Give me a little walk.', 'walk', 'nod'],
  ] as const)('keeps ordinary gesture behavior for %s', async (text, gesture, providerGesture) => {
    const { pending, input, thinkingTrigger } = await startChat(text);
    await finishChat(pending, reply(providerGesture, 'happy', 'A friendly response!'), input, thinkingTrigger, gesture);
  });
  it('retains the existing provider gesture policy for unrelated conversation', async () => {
    const { pending, input, thinkingTrigger } = await startChat('Tell me something interesting.');
    await finishChat(pending, reply('dance', 'happy', 'Here is something interesting!'), input, thinkingTrigger, 'dance');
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
