// Fixed-step loop: the simulation always runs at 60 steps a second, drawing runs as fast as the screen.
// Needed for: fighting-game frame data, replays, rollback, bot playtests, and physics that behaves the same everywhere.
export const STEP = 1 / 60;

export class FixedLoop {
  tick = 0;
  private acc = 0;
  private raf = 0;
  private running = false;
  private halted = false;
  private sim: (tick: number) => void;
  private draw: (alpha: number) => void;
  private maxSteps: number;

  constructor(sim: (tick: number) => void, draw: (alpha: number) => void = () => {}, maxSteps = 5) {
    this.sim = sim;
    this.draw = draw;
    this.maxSteps = maxSteps;
  }

  /** Feed real seconds. Long gaps (a hidden tab) are clamped so the game slows down instead of spiralling. */
  advance(dt: number): number {
    if (dt > 0) this.acc += Math.min(dt, this.maxSteps * STEP); // also ignores NaN
    let n = 0;
    while (this.acc + 1e-9 >= STEP && n < this.maxSteps && !this.halted) {
      this.sim(this.tick++);
      this.acc = Math.max(0, this.acc - STEP);
      n++;
    }
    this.draw(Math.min(1, this.acc / STEP));
    return n;
  }

  /** Safe to call twice. */
  start(): void {
    this.halted = false;
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    const frame = (now: number) => {
      this.advance((now - last) / 1000);
      last = now;
      if (!this.halted) this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  /** Safe to call from inside a step or a draw. */
  stop(): void {
    this.halted = true;
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
