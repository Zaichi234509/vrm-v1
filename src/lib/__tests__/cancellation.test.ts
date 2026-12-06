import { afterEach, describe, expect, it, vi } from 'vitest';
import { installMemoryStorage } from './memoryStorage';
import { LocalAIEngine } from '../localAiEngine';

installMemoryStorage();
afterEach(() => vi.unstubAllGlobals());

describe('provider cancellation', () => {
  it('passes the abort signal to fetch and never starts fallback after intentional abort', async () => {
    installMemoryStorage();
    const engine = new LocalAIEngine();
    const fetchMock = vi.fn((_url: unknown, opts?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      opts?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    const chunks = vi.fn();
    const result = engine.chatStream([], 'Hello!', chunks, controller.signal);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.signal).toBe(controller.signal);
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(chunks).not.toHaveBeenCalled();
  });
  it('omits cancelled messages from provider history', async () => {
    installMemoryStorage();
    const engine = new LocalAIEngine();
    const fetchMock = vi.fn(async (_url: unknown, _opts?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: '[happy] Hello!' } }] }), { headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await engine.chatStream([{ id: 'x', role: 'user', content: 'Cancelled secret', timestamp: 1, cancelled: true }, { id: 'y', role: 'user', content: 'Earlier message', timestamp: 2 }], 'New message', () => {});
    const body = String(fetchMock.mock.calls[0][1]?.body);
    expect(body).not.toContain('Cancelled secret');
    expect(body).toContain('Earlier message');
  });
});

describe('late and offline cancellation', () => {
  it('ignores a late non-abortable response and does not enter fallback', async () => {
    installMemoryStorage();
    const engine = new LocalAIEngine();
    let resolve!: (response: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((done) => { resolve = done; }));
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    const onChunk = vi.fn();
    const pending = engine.chatStream([], 'Hello', onChunk, controller.signal);
    controller.abort();
    resolve(new Response(JSON.stringify({ choices: [{ message: { content: 'Too late' } }] }), { headers: { 'content-type': 'application/json' } }));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(onChunk).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('marks a successful offline fallback after a provider failure', async () => {
    installMemoryStorage();
    const engine = new LocalAIEngine();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      const pending = engine.chatStream([], 'Do your samba!', () => {});
      await vi.runAllTimersAsync();
      const result = await pending;
      expect(result.backend).toBe('built-in');
      expect(result.providerFailure).toBe(true);
    } finally { vi.useRealTimers(); warn.mockRestore(); }
  });
  it('cancels the offline typewriter without sending additional words', async () => {
    installMemoryStorage();
    const engine = new LocalAIEngine();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const controller = new AbortController();
    const onChunk = vi.fn(() => controller.abort());
    await expect(engine.chatStream([], 'Hello', onChunk, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(onChunk).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
