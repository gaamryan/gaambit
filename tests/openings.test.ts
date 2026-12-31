import { test } from "node:test";
import assert from "node:assert/strict";
import { START, fromFen, make, san, parseMove } from "../src/chess.ts";
import { OPENINGS, openingName, bookMove, BOOK_DEPTH } from "../src/openings.ts";
import { Rng } from "../src/kit/rng.ts";

test("openings: every line is legal, written the way the game writes it, and named once", () => {
  const seen = new Set<string>();
  for (const [line, name] of OPENINGS) {
    let p = fromFen(START);
    for (const t of line.split(" ")) { const m = parseMove(p, t); assert.ok(m, `${name}: ${t}`); assert.equal(san(p, m).replace(/[+#]/g, ""), t, name); p = make(p, m); }
    assert.ok(!seen.has(line), line); seen.add(line);
  }
});

test("openings: the longest line played gives the name", () => {
  assert.equal(openingName([]), "");
  assert.equal(openingName(["a3"]), "");
  assert.equal(openingName(["e4", "e5", "Nf3"]), "Open Game");
  assert.equal(openingName("e4 e5 Nf3 Nc6 Bc4 h6 a3".split(" ")), "Italian Game");
});

test("openings: the book gives legal moves, varies, repeats for a seed, and ends", () => {
  const firsts = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) for (let level = 0; level < 4; level++) {
    const run = () => { const rng = new Rng(seed), out: string[] = []; let p = fromFen(START); for (;;) { const t = bookMove(out, level, rng); if (!t) return out; const m = parseMove(p, t); assert.ok(m); out.push(san(p, m)); p = make(p, m); } };
    const a = run(); firsts.add(a[0]!);
    assert.deepEqual(a, run()); assert.ok(a.length <= BOOK_DEPTH[level]!);
  }
  assert.ok(firsts.size >= 3, [...firsts].join());
  assert.equal(bookMove(["a3"], 3, new Rng(1)), "");
});
