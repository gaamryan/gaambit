// Battle's sounds, all made in code: noise and tones, no files.
export type BattleSound = "step" | "hoof" | "whoosh" | "clang" | "thud" | "bonk" | "bones" | "bolt" | "zap" | "boom" | "poof" | "slide" | "chime" | "cheer" | "ice" | "crumble" | "horn";

export function battleSounds(audio: () => AudioContext | null, out: () => AudioNode | null = () => audio()?.destination ?? null): (s: BattleSound, vol?: number) => void {
  let noise: AudioBuffer | null = null;
  const hiss = (ac: AudioContext) => {
    if (noise) return noise;
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    let x = 12345;
    for (let i = 0; i < d.length; i++) { x = (Math.imul(x, 1664525) + 1013904223) | 0; d[i] = x / 2147483648; }
    return noise;
  };
  return (s, vol = 1) => {
    const ac = audio(), dest = out();
    if (!ac || !dest) return;
    const t0 = ac.currentTime;
    const env = (at: number, dur: number, v: number) => { const g = ac.createGain(); g.gain.setValueAtTime(Math.max(0.0001, v * vol), t0 + at); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur); g.connect(dest); return g; };
    const tone = (f: number, to: number, dur: number, v: number, type: OscillatorType = "sine", at = 0) => {
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0 + at); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + at + dur);
      o.connect(env(at, dur, v)); o.start(t0 + at); o.stop(t0 + at + dur + 0.02);
    };
    const rush = (f: number, to: number, dur: number, v: number, q = 1, at = 0, kind: BiquadFilterType = "bandpass") => {
      const n = ac.createBufferSource(), b = ac.createBiquadFilter(); n.buffer = hiss(ac); n.loop = true; b.type = kind; b.Q.value = q;
      b.frequency.setValueAtTime(f, t0 + at); b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + at + dur);
      n.connect(b).connect(env(at, dur, v)); n.start(t0 + at, (at * 7 + f / 9999) % 0.8); n.stop(t0 + at + dur + 0.02);
    };
    switch (s) {
      case "step": rush(500, 200, 0.05, 0.1, 1); break;
      case "hoof": tone(420, 160, 0.05, 0.12, "triangle"); rush(900, 300, 0.04, 0.12); break;
      case "whoosh": rush(400, 1800, 0.18, 0.16, 1.5); break;
      case "clang": for (const [f, v] of [[1240, 0.09], [1873, 0.07], [2711, 0.05], [3390, 0.03]] as const) tone(f, f * 0.99, 0.35, v, "triangle"); rush(4000, 2500, 0.05, 0.2); break;
      case "thud": tone(150, 45, 0.2, 0.4); rush(400, 100, 0.12, 0.25, 0.7, 0, "lowpass"); break;
      case "bonk": tone(520, 210, 0.13, 0.3, "triangle"); tone(90, 60, 0.12, 0.3); break;
      case "bones": for (let i = 0; i < 9; i++) tone(700 + ((i * 397) % 900), 500, 0.05, 0.12, "triangle", i * 0.055 + (i % 3) * 0.02); break;
      case "bolt": tone(300, 1500, 0.22, 0.12, "sawtooth"); rush(900, 4000, 0.22, 0.12, 2); break;
      case "zap": tone(1700, 120, 0.25, 0.14, "sawtooth"); rush(3000, 400, 0.25, 0.2); break;
      case "boom": tone(95, 28, 0.6, 0.55); rush(700, 60, 0.6, 0.5, 0.5, 0, "lowpass"); break;
      case "poof": rush(1400, 300, 0.3, 0.3, 0.7); tone(500, 900, 0.12, 0.08, "sine", 0.04); break;
      case "slide": tone(900, 240, 0.55, 0.12, "sine"); break;
      case "chime": [880, 1175, 1568, 2093].forEach((f, i) => tone(f, f, 0.5, 0.08, "sine", i * 0.08)); break;
      case "ice": [2100, 2800, 3500, 2500].forEach((f, i) => tone(f, f * 0.8, 0.12, 0.08, "triangle", i * 0.04)); rush(6000, 3000, 0.25, 0.14); break;
      case "crumble": for (let i = 0; i < 7; i++) rush(500 - i * 40, 90, 0.16, 0.4, 0.8, i * 0.09, "lowpass"); tone(80, 30, 0.7, 0.4); break;
      case "cheer": for (let i = 0; i < 5; i++) rush(700 + i * 260, 900 + i * 300, 1.1, 0.045, 5, i * 0.06); break;
      case "horn": [196, 262, 330].forEach((f, i) => tone(f, f, i === 2 ? 0.7 : 0.18, 0.1, "sawtooth", i * 0.18)); break;
    }
  };
}
