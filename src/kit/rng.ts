// Seeded random numbers. All gameplay randomness goes through this, never Math.random,
// so a bug, a replay or a bot run can be repeated exactly. `state` is a plain number: save it with the game.
export class Rng {
  state: number;
  constructor(seed = 1) {
    this.state = seed >>> 0;
  }
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }
  pick<T>(list: readonly T[]): T {
    if (!list.length) throw Error("pick from an empty list");
    return list[this.int(0, list.length - 1)]!;
  }
  weighted<T>(list: readonly (readonly [T, number])[]): T {
    const total = list.reduce((s, [, w]) => s + w, 0);
    if (!(total > 0)) throw Error("weights must add up to more than 0");
    let r = this.next() * total;
    for (const [v, w] of list) if ((r -= w) < 0) return v;
    return list[list.length - 1]![0];
  }
}
