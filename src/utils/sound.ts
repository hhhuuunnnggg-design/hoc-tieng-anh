let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.14,
  delay = 0,
  endFreq?: number,
) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  correct(enabled: boolean, combo = 1) {
    if (!enabled) return;
    const semitoneBoost = Math.min(10, Math.max(0, combo - 1));
    const root = 523.25 * Math.pow(2, semitoneBoost / 12); // C5 upward
    playTone(root, 0.13, 'triangle', 0.14, 0);
    playTone(root * 1.25, 0.18, 'sine', 0.12, 0.06);
  },

  wrong(enabled: boolean) {
    if (!enabled) return;
    playTone(210, 0.16, 'sawtooth', 0.09, 0, 145);
    playTone(165, 0.2, 'triangle', 0.09, 0.09, 120);
  },

  flip(enabled: boolean) {
    if (!enabled) return;
    playTone(320, 0.08, 'sine', 0.08, 0, 520);
  },

  match(enabled: boolean, combo = 1) {
    if (!enabled) return;
    const base = 440 * Math.pow(2, Math.min(8, combo) / 12);
    playTone(base, 0.1, 'sine', 0.12, 0);
    playTone(base * 1.5, 0.14, 'triangle', 0.12, 0.05);
  },

  laser(enabled: boolean) {
    if (!enabled) return;
    playTone(880, 0.12, 'sawtooth', 0.08, 0, 260);
    playTone(1180, 0.08, 'sine', 0.07, 0.02, 540);
  },

  victory(enabled: boolean) {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, 0.24, 'triangle', 0.13, idx * 0.085);
    });
  },

  click(enabled: boolean) {
    if (!enabled) return;
    playTone(620, 0.04, 'sine', 0.05, 0);
  },
};

export function speakEnglish(
  text: string,
  accent: 'en-US' | 'en-GB' = 'en-US',
  rate = 0.95,
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const clean = text.trim();
  if (!clean) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = accent;
    utter.rate = Math.min(1.4, Math.max(0.6, rate));
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang === accent && /Google|Natural|Microsoft|Samantha|Daniel/i.test(v.name)) ||
      voices.find((v) => v.lang === accent) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (preferred) {
      utter.voice = preferred;
    }
    window.speechSynthesis.speak(utter);
  } catch {
    // Speech synthesis unavailable in this browser context
  }
}
