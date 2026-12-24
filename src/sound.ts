/** Every sound is synthesised, so there are no audio files to load. */

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let muted = false;

export const setMuted = (value: boolean) => void (muted = value);

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return ctx;
  } catch {
    return null;
  }
}

function envelope(ac: AudioContext, at: number, length: number, volume: number) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.012, length / 4));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(ac.destination);
  return gain;
}

/** Filtered noise: the papery part of a card. */
function brush(from: number, to: number, length: number, volume: number, delay = 0) {
  const ac = audio();
  if (!ac) return;
  const at = ac.currentTime + delay;
  const source = ac.createBufferSource();
  source.buffer = noise;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from * (0.92 + Math.random() * 0.16), at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  source.connect(filter).connect(envelope(ac, at, length, volume));
  source.start(at, Math.random() * 0.2, length);
}

function tone(frequency: number, end: number, length: number, volume: number, delay = 0) {
  const ac = audio();
  if (!ac) return;
  const at = ac.currentTime + delay;
  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, at);
  osc.frequency.exponentialRampToValueAtTime(end, at + length);
  osc.connect(envelope(ac, at, length, volume));
  osc.start(at);
  osc.stop(at + length);
}

export const sound = {
  flip() {
    brush(1800, 4200, 0.07, 0.16);
    brush(3200, 1500, 0.05, 0.1, 0.05);
  },
  slide: () => brush(2600, 900, 0.15, 0.1),
  snap() {
    brush(2800, 1200, 0.045, 0.22);
    tone(170, 85, 0.07, 0.16);
  },
  foundation(rank: number) {
    sound.snap();
    const pitch = 392 * 2 ** (rank / 13);
    tone(pitch, pitch, 0.22, 0.045, 0.02);
  },
  deny: () => tone(130, 95, 0.09, 0.1),
  deal() {
    for (let i = 0; i < 9; i++) brush(2400, 1100, 0.06, 0.08, i * 0.055);
  },
  win: () => [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.5, 0.07, i * 0.11)),
};
