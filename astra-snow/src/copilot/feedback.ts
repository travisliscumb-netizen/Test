// Voice, sound and haptics — the channels that work without looking.
//
// iOS facts this module is written around (not yet confirmed on the target
// phone; see docs/FIELD-TEST.md):
//  - speechSynthesis and Web Audio stay silent until unlocked inside a tap.
//  - navigator.vibrate does not exist on iOS Safari. iOS 18 gives a haptic tick
//    when an <input type="checkbox" switch> is toggled by a user gesture;
//    we toggle a hidden one from inside the tap handler.
//  - navigator.audioSession (Safari 16.4+) can opt out of the silent switch.

const ABBREV: [RegExp, string][] = [
  // "St" before a capitalised name is Saint ("St Vincent St" -> Saint Vincent Street).
  [/\bSt\.?(?= [A-Z][a-z])/g, 'Saint'],
  [/\bSt\b\.?/g, 'Street'],
  [/\bCres\b/g, 'Crescent'],
  [/\bCrt\b|\bCt\b/g, 'Court'],
  [/\bSq\b/g, 'Square'],
  [/\bRd\b/g, 'Road'],
  [/\bAve\b|\bAv\b/g, 'Avenue'],
  [/\bE\b$/g, 'East'],
  [/\bdrvwy\b|\bdrwy\b/gi, 'driveway'],
  [/\bbtwn\b/gi, 'between'],
  [/\bposs\b/gi, 'possible'],
  [/\bblvd\b/gi, 'boulevard'],
  [/\bgrbg\b/gi, 'garbage'],
  [/\bret\.\s?/gi, 'retaining '],
  [/\bCARFUL\b/gi, 'careful'],
  [/\bx2\b/gi, 'two'],
  [/@/g, ' at '],
  [/(\d+)"/g, '$1 inch'],
  [/\bAC\b/g, 'A C'],
];

const KEEP_CAPS = new Set(['A', 'C']);

export function speakable(text: string): string {
  let t = text.replace(/\([^)]*\)/g, ' '); // parenthetical asides stay on screen, not in the air
  for (const [re, rep] of ABBREV) t = t.replace(re, rep);
  t = t.replace(/[-–—]+/g, ', ').replace(/…/g, '.').replace(/\s+/g, ' ').trim();
  // Shouted words read badly (and short ones get spelled out as letters):
  // lowercase every all-caps word except deliberate acronyms, then
  // sentence-case the start so it reads as an instruction.
  t = t.replace(/\b[A-Z]{2,}\b/g, (w) => (KEEP_CAPS.has(w) ? w : w.toLowerCase()));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export type ToneKind = 'done' | 'approach' | 'alert' | 'undo' | 'start' | 'complete' | 'combo' | 'levelup' | 'achievement' | 'coin';

/** Novelty voices shipped with Apple devices: never pick these for instructions. */
const NOVELTY = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Grandma|Grandpa|Eddy|Flo|Reed|Rocko|Sandy|Shelley/i;

export class Feedback {
  voiceOn = true;
  soundOn = true;
  private ctx: AudioContext | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private voiceFailed = false;
  private unlocked = false;
  private hapticEl: HTMLLabelElement | null = null;
  private speakingPriority = 0;
  /** Held so WebKit does not garbage-collect it mid-sentence (its onend would never fire). */
  private current: SpeechSynthesisUtterance | null = null;
  private speakTimer: number | null = null;
  private stuckTimer: number | null = null;

  /** Call from inside a user tap. Idempotent; re-arms audio that iOS closed. */
  unlock(): void {
    if (!this.ctx || this.ctx.state === 'closed') {
      try {
        const nav = navigator as Navigator & { audioSession?: { type: string } };
        // 'playback' keeps cues audible with the ring/silent switch on.
        if (nav.audioSession) nav.audioSession.type = 'playback';
      } catch {
        /* not supported */
      }
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    this.wake();
    if (this.unlocked) return;
    this.unlocked = true;
    if ('speechSynthesis' in window) {
      this.pickVoice();
      speechSynthesis.addEventListener?.('voiceschanged', () => this.pickVoice());
      // A short real utterance at zero volume inside the gesture unlocks
      // speech on iOS (a whitespace-only one can stall the queue instead).
      const u = new SpeechSynthesisUtterance('ready');
      u.volume = 0;
      u.rate = 2;
      speechSynthesis.speak(u);
    }
    // Hidden iOS switch for haptics.
    const label = document.createElement('label');
    label.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none';
    label.setAttribute('aria-hidden', 'true');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    this.hapticEl = label;
  }

  /** After the app returns to the foreground: un-stick audio and speech. */
  wake(): void {
    const c = this.ctx;
    // iOS reports 'interrupted' (not 'suspended') after a call or a lock.
    if (c && c.state !== 'running' && c.state !== 'closed') void c.resume().catch(() => undefined);
    if ('speechSynthesis' in window && speechSynthesis.paused) speechSynthesis.resume();
  }

  private pickVoice(): void {
    const vs = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('en') && !NOVELTY.test(v.name));
    const local = vs.filter((v) => v.localService);
    const pool = local.length ? local : vs;
    this.voice =
      pool.find((v) => /en-CA/i.test(v.lang.replace('_', '-'))) ??
      pool.find((v) => /Samantha|Ava|Evan|Zoe|Alex|Karen|Daniel|Moira/i.test(v.name)) ??
      pool.find((v) => /en-US/i.test(v.lang.replace('_', '-'))) ??
      pool[0] ??
      null;
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  get audioState(): string {
    return this.ctx?.state ?? 'off';
  }

  /** Haptic tick. Only effective inside a user gesture on iOS. */
  haptic(pattern: 'tap' | 'success' | 'warn' = 'tap'): void {
    try {
      if ('vibrate' in navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern === 'success' ? [12, 40, 18] : pattern === 'warn' ? [30, 60, 30] : 10);
        return;
      }
      this.hapticEl?.click();
      if (pattern !== 'tap') setTimeout(() => this.hapticEl?.click(), 70);
    } catch {
      /* ignore */
    }
  }

  /** Short synthesized cue. Game cues use square/triangle waves (arcade feel). */
  tone(kind: ToneKind): void {
    if (!this.soundOn || !this.ctx) return;
    const c = this.ctx;
    if (c.state !== 'running') void c.resume().catch(() => undefined);
    // [frequency Hz, start s, duration s, wave]
    type Note = [number, number, number, OscillatorType?];
    const seq: Record<ToneKind, Note[]> = {
      // Lock-on confirm: two clean high beeps.
      done: [[1320, 0, 0.07], [1760, 0.09, 0.14]],
      // Radar ping.
      approach: [[1050, 0, 0.18]],
      // Master caution: low two-tone.
      alert: [[620, 0, 0.14, 'triangle'], [440, 0.17, 0.24, 'triangle']],
      undo: [[880, 0, 0.07], [660, 0.08, 0.12]],
      // Engine-start sequence.
      start: [[330, 0, 0.12, 'triangle'], [440, 0.13, 0.12, 'triangle'], [660, 0.26, 0.12, 'triangle'], [880, 0.39, 0.3]],
      complete: [[523, 0, 0.16, 'triangle'], [659, 0.16, 0.16, 'triangle'], [784, 0.32, 0.16, 'triangle'], [1047, 0.48, 0.6]],
      // Streak: rapid triple beep.
      combo: [[1480, 0, 0.05], [1480, 0.08, 0.05], [1976, 0.16, 0.12]],
      // Promotion: rising fanfare.
      levelup: [[392, 0, 0.14, 'triangle'], [523, 0.14, 0.14, 'triangle'], [659, 0.28, 0.14, 'triangle'], [784, 0.42, 0.45, 'triangle']],
      achievement: [[988, 0, 0.1], [1319, 0.1, 0.1], [1976, 0.2, 0.32]],
      coin: [[1320, 0, 0.07], [1760, 0.09, 0.14]],
    };
    const t0 = c.currentTime + 0.01;
    for (const [f, s, d, wave] of seq[kind]) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = wave ?? 'sine';
      o.frequency.value = f;
      // Square waves are much louder per unit gain: keep them polite.
      const peak = wave === 'square' ? 0.08 : 0.22;
      g.gain.setValueAtTime(0.0001, t0 + s);
      g.gain.exponentialRampToValueAtTime(peak, t0 + s + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + s + d);
      o.connect(g).connect(c.destination);
      o.start(t0 + s);
      o.stop(t0 + s + d + 0.02);
    }
  }

  /**
   * Speak. A higher or equal priority replaces what is playing; a lower one
   * is dropped (it would be stale by the time the current one finished).
   *
   * WebKit drops an utterance spoken in the same tick as cancel(), and may
   * never fire onend for a cancelled one, so: a short gap after cancel, and a
   * watchdog that frees the channel if onend never comes.
   */
  say(text: string, priority = 1): void {
    if (!this.voiceOn || !('speechSynthesis' in window) || !text) return;
    const s = window.speechSynthesis;
    const busy = (s.speaking || s.pending) && this.current !== null;
    if (busy && priority < this.speakingPriority) return;
    if (this.speakTimer !== null) window.clearTimeout(this.speakTimer);
    let gap = 0;
    if (busy || s.speaking || s.pending) {
      s.cancel();
      gap = 140;
    }
    this.speakingPriority = priority;
    this.speakTimer = window.setTimeout(() => {
      this.speakTimer = null;
      this.speakNow(text, priority, true);
    }, gap);
  }

  private speakNow(text: string, priority: number, allowRetry: boolean): void {
    const s = window.speechSynthesis;
    if (s.paused) s.resume();
    const u = new SpeechSynthesisUtterance(text);
    if (this.voice && !this.voiceFailed) u.voice = this.voice;
    u.lang = (!this.voiceFailed && this.voice?.lang) || 'en-CA';
    u.rate = 1.04;
    u.pitch = 1;
    u.volume = 1;
    const finish = () => {
      if (this.current !== u) return;
      this.current = null;
      this.speakingPriority = 0;
      if (this.stuckTimer !== null) window.clearTimeout(this.stuckTimer);
      this.stuckTimer = null;
    };
    u.onend = finish;
    u.onerror = (e) => {
      const err = (e as SpeechSynthesisErrorEvent).error;
      finish();
      // A listed voice that is not actually installed fails here: fall back
      // to the system default once rather than going silent all night.
      if (allowRetry && err !== 'interrupted' && err !== 'canceled') {
        this.voiceFailed = true;
        this.speakNow(text, priority, false);
      }
    };
    this.current = u;
    if (this.stuckTimer !== null) window.clearTimeout(this.stuckTimer);
    this.stuckTimer = window.setTimeout(finish, 4000 + text.length * 110);
    s.speak(u);
  }
}
