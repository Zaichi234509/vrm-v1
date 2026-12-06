import { useEffect, useRef, useState } from 'react';
import { VrmStage, type StageDiagnostics } from '../components/VrmStage';
import { supportsGesture } from '../lib/vrm/rigCapabilities';
import { GESTURE_PRIORITY } from '../lib/vrm/vrmGestureController';
import { createBrowserVoiceController, type VoiceController } from '../lib/voice/voiceController';
import type { HuTaoEmotion, HuTaoGesture } from '../types';

const movements: { label: string; value: HuTaoGesture }[] = [
  { label: 'Idle', value: 'idle' }, { label: 'Wave', value: 'wave' },
  { label: 'Nod', value: 'nod' }, { label: 'Shake head', value: 'shake' },
  { label: 'Point', value: 'point' }, { label: 'Thinking', value: 'think' },
  { label: 'Cheer', value: 'cheer' }, { label: 'Walk', value: 'walk' },
  { label: 'Dance', value: 'dance' }, { label: 'Samba', value: 'samba' },
];
const emotions: { label: string; value: HuTaoEmotion; names: string[] }[] = [
  { label: 'Neutral', value: 'neutral', names: [] },
  { label: 'Happy', value: 'happy', names: ['happy'] },
  { label: 'Sad', value: 'sad', names: ['sad'] },
  { label: 'Angry', value: 'angry', names: ['angry'] },
  { label: 'Surprised', value: 'surprised', names: ['Surprised', 'surprised'] },
];
const button = 'rounded border border-amber-500/50 px-2 py-1 text-sm disabled:opacity-40';

export default function CharacterQA() {
  const [status, setStatus] = useState<StageDiagnostics | null>(null);
  const [gesture, setGesture] = useState<HuTaoGesture>('idle');
  const [trigger, setTrigger] = useState(0);
  const [priority, setPriority] = useState<number>(GESTURE_PRIORITY.user);
  const [selectedPriority, setSelectedPriority] = useState<number>(GESTURE_PRIORITY.user);
  const [emotion, setEmotion] = useState<HuTaoEmotion>('neutral');
  const [blink, setBlink] = useState(false);
  const [mouth, setMouth] = useState(false);
  const [motion, setMotion] = useState(true);
  const [stageMounted, setStageMounted] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceIndex, setVoiceIndex] = useState('');
  const [text, setText] = useState('Hello! This is a browser voice test.');
  const controller = useRef<VoiceController | null>(null);
  const id = useRef(0);

  useEffect(() => {
    const voice = createBrowserVoiceController(setSpeaking, setVoiceError);
    controller.current = voice;
    setVoiceAvailable(voice.available);
    const synth = window.speechSynthesis;
    const updateVoices = () => {
      try { setVoices(synth?.getVoices() ?? []); } catch { setVoiceError('Could not list browser voices.'); }
    };
    updateVoices();
    synth?.addEventListener?.('voiceschanged', updateVoices);
    return () => {
      synth?.removeEventListener?.('voiceschanged', updateVoices);
      voice.dispose();
      controller.current = null;
    };
  }, []);

  const perform = (value: HuTaoGesture) => {
    setGesture(value);
    setPriority(selectedPriority);
    setTrigger((n) => n + 1);
  };
  const has = (name: string) => status?.expressions.includes(name) ?? false;
  const mouthSupported = ['aa', 'ih', 'oh'].some(has);
  return <main className="min-h-screen bg-stone-950 p-4 text-stone-100">
    <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div><h1 className="text-2xl font-bold text-amber-200">Character QA Panel</h1><p className="text-sm">Development only · actual bundled VRM and existing controllers</p></div>
      <a className="underline text-amber-200" href={window.location.pathname}>Return to normal companion / AI chat</a>
    </header>
    <div className="grid gap-4 lg:grid-cols-2">
      <section aria-label="Character stage" className="h-[55vh] min-h-[320px] overflow-hidden rounded border border-stone-700">
        {stageMounted && <VrmStage vrmUrl="/hutao.vrm" emotion={emotion} gesture={gesture} gestureTrigger={trigger}
          gesturePriority={priority} isTalking={mouth || speaking} isThinking={false} animationsEnabled={motion}
          cameraPreset="full" onDiagnostics={setStatus} testBlink={blink} />}
      </section>
      <div className="space-y-4">
        <section className="rounded border border-stone-700 p-3" aria-label="Model status">
          <h2 className="font-bold text-amber-200">Model status</h2>
          <p>WebGL initialization: {status?.webgl ?? 'waiting'} · Model: {status?.model ?? 'waiting'} · Humanoid: {status?.model === 'ready' ? (status.humanoid ? 'available' : 'missing') : 'unknown'}</p>
          <p>Render call: {status?.rendered ? 'observed at least once (visibility not verified)' : 'not observed'}</p>
          <p>Expressions: {status?.model === 'ready' ? (status.expressions.join(', ') || 'none available') : 'unknown until loaded'}</p>
          {status?.error && <p role="alert" className="text-red-300">{status.error}</p>}
          <button className={button} onClick={() => { setStageMounted((v) => !v); setStatus(null); }}>{stageMounted ? 'Unmount stage' : 'Remount stage'}</button>
        </section>
        <section className="rounded border border-stone-700 p-3" aria-label="Movement testing">
          <h2 className="font-bold text-amber-200">Movement testing</h2>
          <label>Priority <select aria-label="Gesture priority" className="bg-stone-800" value={selectedPriority} onChange={(e) => setSelectedPriority(Number(e.target.value))}>
            <option value={GESTURE_PRIORITY.user}>User 100</option><option value={GESTURE_PRIORITY.context}>Context 80</option><option value={GESTURE_PRIORITY.provider}>Provider 60</option><option value={GESTURE_PRIORITY.thinking}>Thinking 20</option>
          </select></label>{' '}
          <label><input type="checkbox" checked={motion} onChange={(e) => { setMotion(e.target.checked); if (!e.target.checked) perform('idle'); }} /> Motion enabled</label>
          <div className="mt-2 flex flex-wrap gap-2">{movements.map(({ label, value }) => {
            const supported = status?.model === 'ready' && status.rig && supportsGesture(status.rig, value);
            return <button key={value} className={button} disabled={!supported || (!motion && value !== 'idle')} title={!supported ? 'Model not ready or required bones missing' : 'Submit gesture (visual result must be checked)'} onClick={() => perform(value)}>{label}{status?.model === 'ready' && !supported ? ' (unsupported)' : ''}</button>;
          })}</div>
          <p className="mt-1 text-xs text-stone-400">Higher priority interrupts lower; equal replaces. Idle cancels. A click is not proof of visible motion.</p>
        </section>
        <section className="rounded border border-stone-700 p-3" aria-label="Expression testing">
          <h2 className="font-bold text-amber-200">Expression and mouth testing</h2>
          <div className="flex flex-wrap gap-2">{emotions.map(({ label, value, names }) => <button className={button} key={value} disabled={status?.model !== 'ready' || (names.length > 0 && !names.some(has))} aria-pressed={emotion === value} onClick={() => setEmotion(value)}>{label}{status?.model === 'ready' && names.length > 0 && !names.some(has) ? ' (unsupported)' : ''}</button>)}
            <button className={button} disabled={!has('blink')} aria-pressed={blink} onClick={() => setBlink((v) => !v)}>Blink {blink ? 'on' : 'off'}{status?.model === 'ready' && !has('blink') ? ' (unsupported)' : ''}</button>
            <button className={button} disabled={!mouthSupported} aria-pressed={mouth} onClick={() => setMouth((v) => !v)}>Manual mouth {mouth ? 'on' : 'off'}{status?.model === 'ready' && !mouthSupported ? ' (unsupported)' : ''}</button>
          </div><p className="mt-1 text-xs text-stone-400">Mouth uses approximate animation, not phoneme-level lip sync. Manual mouth and speech are independent; turn both off to check reset.</p>
        </section>
        <section className="rounded border border-stone-700 p-3" aria-label="Voice testing">
          <h2 className="font-bold text-amber-200">Browser voice testing</h2>
          <p>{voiceAvailable ? 'Speech synthesis available' : 'Speech synthesis unavailable'} · {speaking ? 'Speaking' : 'Not speaking'}</p>
          {voiceError && <p role="alert" className="text-red-300">{voiceError}</p>}
          <label><input type="checkbox" disabled={!voiceAvailable} checked={voiceEnabled} onChange={(e) => { setVoiceEnabled(e.target.checked); if (!e.target.checked) controller.current?.stop(); }} /> Voice enabled</label>
          <label className="block">Browser voice <select aria-label="Browser voice" className="max-w-full bg-stone-800" value={voiceIndex} onChange={(e) => setVoiceIndex(e.target.value)}><option value="">Automatic / browser default</option>{voices.map((voice, index) => <option key={index} value={index}>{voice.name} ({voice.lang})</option>)}</select></label>
          <label className="block">Speech text <textarea className="block w-full rounded bg-stone-800 p-2" value={text} onChange={(e) => setText(e.target.value)} /></label>
          <div className="mt-2 flex gap-2"><button className={button} disabled={!voiceEnabled || !voiceAvailable || !text.trim()} onClick={() => { setVoiceError(''); if (!controller.current?.speak(String(++id.current), text, voiceIndex === '' ? undefined : voices[Number(voiceIndex)])) setVoiceError('Speech could not be started.'); }}>Speak</button><button className={button} disabled={!voiceAvailable} onClick={() => controller.current?.stop()}>Stop speaking</button></div>
          <p className="text-xs text-stone-400">Voice selection and audio availability depend on the browser and OS.</p>
        </section>
        <section className="rounded border border-stone-700 p-3"><h2 className="font-bold text-amber-200">Real AI interaction</h2><p>Use <a className="underline text-amber-200" href={window.location.pathname}>normal companion chat</a> to test AI gestures, voice/motion toggles, Stop generating and Stop speaking. This panel does not send AI requests. For priority, start a high-priority dance then submit a lower-priority gesture above.</p></section>
      </div>
    </div>
  </main>;
}
