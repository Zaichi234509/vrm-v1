/** Browser speech adapter. Speech synthesis gives no phoneme timing or reliable gender metadata. */
export class VoiceController {
  private generation = 0;
  private spokenIds = new Set<string>();
  private disposed = false;

  constructor(
    private readonly synth: SpeechSynthesis | null,
    private readonly makeUtterance: ((text: string) => SpeechSynthesisUtterance) | null,
    private readonly onSpeaking: (speaking: boolean) => void,
    private readonly onError?: (message: string) => void,
  ) {}

  get available(): boolean { return !!this.synth && !!this.makeUtterance && !this.disposed; }

  speak(id: string, text: string, selectedVoice?: SpeechSynthesisVoice): boolean {
    if (!this.available || !text.trim() || this.spokenIds.has(id)) return false;
    this.stop();
    const generation = this.generation;
    try {
      const utterance = this.makeUtterance!(text);
      utterance.lang = 'en-US';
      utterance.pitch = 1.14;
      utterance.rate = 1.04;
      // Browsers do not provide a gender field: names are hints, not a guarantee.
      let voices: SpeechSynthesisVoice[] = [];
      try { voices = this.synth!.getVoices(); } catch { /* browser default voice remains usable */ }
      const english = voices.filter((voice) => /^en(?:-|$)/i.test(voice.lang));
      const preferred = english.find((voice) => /female|samantha|zira|jenny|aria|susan/i.test(voice.name));
      utterance.voice = selectedVoice ?? preferred ?? english[0] ?? null;
      utterance.onstart = () => { if (!this.disposed && generation === this.generation) this.onSpeaking(true); };
      const finish = () => { if (!this.disposed && generation === this.generation) this.onSpeaking(false); };
      utterance.onend = finish;
      utterance.onerror = (event) => {
        if (!this.disposed && generation === this.generation) this.onError?.(event.error || 'Speech playback failed');
        finish();
      };
      this.synth!.speak(utterance);
      this.spokenIds.add(id);
      return true;
    } catch (error) {
      this.onError?.(error instanceof Error ? error.message : 'Speech playback failed');
      this.onSpeaking(false);
      return false;
    }
  }

  stop(): void {
    this.generation++;
    try { this.synth?.cancel(); } catch { /* speech must never break chat */ }
    if (!this.disposed) this.onSpeaking(false);
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.spokenIds.clear();
  }
}

export function createBrowserVoiceController(onSpeaking: (speaking: boolean) => void, onError?: (message: string) => void): VoiceController {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
    return new VoiceController(null, null, onSpeaking, onError);
  }
  return new VoiceController(window.speechSynthesis, (text) => new SpeechSynthesisUtterance(text), onSpeaking, onError);
}
