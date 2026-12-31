import { test } from "node:test";
import assert from "node:assert/strict";
import { START, fromFen, toFen, perft, legal, make, san, parseMove, result, repKey, think, inCheck, sqOf, LEVELS, type Pos } from "../src/chess.ts";
import { LESSONS } from "../src/lessons.ts";
import { Rng } from "../src/kit/rng.ts";

test("gaambit: move counts match the known numbers", () => {
  assert.equal(perft(fromFen(START), 3), 8902);
  assert.equal(perft(fromFen(START), 4), 197281);
  // "Kiwipete": castling, pins, en passant and promotions all at once
  assert.equal(perft(fromFen("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"), 3), 97862);
  assert.equal(perft(fromFen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1"), 4), 43238);
  assert.equal(perft(fromFen("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8"), 3), 62379);
});

test("gaambit: FEN goes in and comes out the same", () => {
  for (const f of [START, "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R b Kq e3 4 9"]) assert.equal(toFen(fromFen(f)), f);
});

test("gaambit: notation, typed moves and special moves", () => {
  let p = fromFen(START);
  const play = (t: string) => { const m = parseMove(p, t); assert.ok(m, `no move for ${t}`); const s = san(p, m); p = make(p, m); return s; };
  assert.equal(play("e2e4"), "e4");
  assert.equal(play("e5"), "e5");
  assert.equal(play("Nf3"), "Nf3");
  assert.equal(play("b8c6"), "Nc6");
  assert.equal(play("Bc4"), "Bc4");
  assert.equal(play("Nf6"), "Nf6");
  assert.equal(play("O-O"), "O-O");
  assert.equal(p.b[sqOf("g1")], 6);
  assert.equal(p.b[sqOf("f1")], 4);
  assert.equal(parseMove(p, "e1e2"), null);
  // en passant
  p = fromFen("4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1");
  play("e4");
  assert.equal(play("dxe3"), "dxe3");
  assert.equal(p.b[sqOf("e4")], 0);
  // promotion, with check
  p = fromFen("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
  assert.equal(play("a7a8"), "a8=Q+");
  // two knights can reach the same square
  p = fromFen("4k3/8/8/8/8/8/8/1N2KN2 w - - 0 1");
  assert.equal(play("b1d2"), "Nbd2");
});

test("gaambit: ends of the game", () => {
  assert.equal(result(fromFen("R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1")), "checkmate");
  assert.equal(result(fromFen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1")), "stalemate");
  assert.equal(result(fromFen("7k/8/6K1/8/8/8/8/5B2 w - - 0 1")), "material");
  assert.equal(result(fromFen("7k/8/6K1/8/8/8/8/5R2 w - - 99 80")), "");
  assert.equal(result(fromFen("7k/8/6K1/8/8/8/8/5R2 w - - 100 80")), "fifty");
  const p = fromFen(START), k = repKey(p);
  assert.equal(result(p, [k, k]), "");
  assert.equal(result(p, [k, "x", k, "y", k]), "repetition");
});

test("gaambit: the computer plays legal moves, the same way for the same seed, and finds a mate", () => {
  for (let level = 0; level < 3; level++) {
    const run = (seed: number) => {
      let p: Pos = fromFen(START); const rng = new Rng(seed); const out: string[] = [];
      for (let i = 0; i < 16; i++) {
        const m = think(p, level, rng);
        if (!m) break;
        assert.ok(legal(p).some((o) => o.from === m.from && o.to === m.to && o.promo === m.promo), "illegal move");
        out.push(san(p, m)); p = make(p, m);
      }
      return out.join(" ");
    };
    assert.equal(run(5), run(5), `level ${level} should repeat`);
  }
  const mate = fromFen("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1");
  for (const level of [1, 2, 3]) assert.equal(san(mate, think(mate, level, new Rng(1))!), "Ra8#", LEVELS[level]!.name);
  // Club level takes a free queen
  const free = fromFen("4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1");
  assert.equal(san(free, think(free, 2, new Rng(1))!), "exd5");
});

test("gaambit: every lesson can be finished", () => {
  for (const L of LESSONS) {
    const p = fromFen(L.fen);
    if (L.goal) {
      const wins = legal(p).filter((m) => { const n = make(p, m); return inCheck(n) && (L.goal === "check" || !legal(n).length); });
      assert.ok(wins.length >= 1, `${L.id} has no answer`);
      if (L.goal === "mate") assert.equal(wins.length, 1, `${L.id} should have one answer`);
      continue;
    }
    // walk the only white piece that moves from star to star, breadth first
    let left = new Set(L.stars!.map(sqOf)); let cur = p; let steps = 0;
    while (left.size && steps < 12) {
      type Node = { p: Pos; path: number };
      let frontier: Node[] = [{ p: cur, path: 0 }]; let hit: Pos | null = null;
      for (let d = 0; d < 4 && !hit; d++) {
        const next: Node[] = [];
        for (const n of frontier) for (const m of legal(n.p)) {
          const q = make(n.p, m); q.turn = 0; q.ep = -1;
          if (left.has(m.to)) { hit = q; left.delete(m.to); break; }
          next.push({ p: q, path: n.path + 1 });
        }
        frontier = next;
      }
      assert.ok(hit, `${L.id}: can't reach a star`);
      cur = hit!; steps++;
    }
    assert.equal(left.size, 0, `${L.id} stars left`);
  }
});

test("gaambit: the computer finishes a won endgame instead of wandering", () => {
  for (const [fen, level] of [["8/8/8/4k3/8/8/1q6/7K w - - 0 1", 1], ["8/8/8/4k3/8/8/1q6/7K w - - 0 1", 2], ["8/8/8/4k3/8/8/1r6/7K w - - 0 1", 2], ["4k3/8/8/8/8/8/p7/7K w - - 0 1", 2]] as const) {
    let p = fromFen(fen); const seen = [repKey(p)]; const rng = new Rng(3), me = new Rng(11); let end = "";
    for (let i = 0; i < 120 && !(end = result(p, seen)); i++) {
      const m = p.turn === 0 ? me.pick(legal(p)) : think(p, level, rng, seen)!;
      p = make(p, m); seen.push(repKey(p));
    }
    assert.equal(end, "checkmate", `${fen} at ${LEVELS[level]!.name}`);
  }
});

test("gaambit: the check lesson has a safe answer and an unsafe one", () => {
  const L = LESSONS.find((l) => l.id === "check")!, p = fromFen(L.fen);
  const checks = legal(p).filter((m) => inCheck(make(p, m)));
  assert.ok(checks.some((m) => !legal(make(p, m)).some((r) => r.to === m.to)));
  assert.ok(checks.some((m) => legal(make(p, m)).some((r) => r.to === m.to)));
});
