// Runs the computer player off the main thread, so the page never waits for it.
import { think, type Pos } from "./chess.ts";
import { Rng } from "./kit/rng.ts";

const me = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage(m: unknown): void };
me.onmessage = (e) => {
  const { id, pos, level, rngState, seen } = e.data as { id: number; pos: Pos; level: number; rngState: number; seen: string[] };
  const rng = new Rng();
  rng.state = rngState;
  me.postMessage({ id, move: think(pos, level, rng, seen), rngState: rng.state });
};
