// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import CharacterQA from '../CharacterQA';

const stage = vi.hoisted(() => ({ props: null as any }));
vi.mock('../../components/VrmStage', () => ({
  VrmStage: (props: any) => { stage.props = props; return <div data-testid="actual-stage-mock" />; },
}));
const ready = { webgl: 'ready', model: 'ready', rendered: true, humanoid: true, error: null,
  rig: { hips: true, spine: true, head: true, leftUpperArm: true, rightUpperArm: true, rightLowerArm: false, leftUpperLeg: true, rightUpperLeg: true },
  expressions: ['happy', 'sad', 'blink', 'aa'] };
let synth: any;
let utterances: any[];
beforeEach(() => {
  utterances = [];
  synth = { getVoices: vi.fn(() => [{ name: 'Example', lang: 'en-US' }]), speak: vi.fn((u) => utterances.push(u)), cancel: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('development QA panel integration with a mocked stage and speech API', () => {
  it('reports readiness, blocks unsupported actions and routes controls into stage props', () => {
    render(<CharacterQA />);
    expect((screen.getByRole('button', { name: 'Dance' }) as HTMLButtonElement).disabled).toBe(true);
    act(() => stage.props.onDiagnostics(ready));
    expect(screen.getByText(/observed at least once/)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Wave \(unsupported\)/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Angry \(unsupported\)/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Gesture priority'), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dance' }));
    expect(stage.props.gesture).toBe('dance'); expect(stage.props.gesturePriority).toBe(60);
    fireEvent.click(screen.getByRole('button', { name: 'Happy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Blink off' }));
    fireEvent.click(screen.getByRole('button', { name: 'Manual mouth off' }));
    expect(stage.props.emotion).toBe('happy'); expect(stage.props.testBlink).toBe(true); expect(stage.props.isTalking).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Manual mouth on' }));
    expect(stage.props.isTalking).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Unmount stage' }));
    expect(screen.queryByTestId('actual-stage-mock')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remount stage' }));
    expect(screen.getByTestId('actual-stage-mock')).toBeTruthy();
  });
  it('selects a voice, drives mouth from speech, stops and reports errors', () => {
    const { unmount } = render(<CharacterQA />);
    act(() => stage.props.onDiagnostics(ready));
    fireEvent.click(screen.getByLabelText('Voice enabled'));
    fireEvent.change(screen.getByLabelText('Browser voice'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Speak' }));
    expect(utterances[0].voice).toEqual({ name: 'Example', lang: 'en-US' });
    act(() => utterances[0].onstart());
    expect(stage.props.isTalking).toBe(true);
    act(() => utterances[0].onerror({ error: 'audio-busy' }));
    expect(screen.getByRole('alert').textContent).toContain('audio-busy');
    expect(stage.props.isTalking).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Speak' }));
    act(() => utterances[1].onstart());
    fireEvent.click(screen.getByRole('button', { name: 'Stop speaking' }));
    expect(stage.props.isTalking).toBe(false);
    unmount();
    expect(synth.removeEventListener).toHaveBeenCalledWith('voiceschanged', expect.any(Function));
  });
});
