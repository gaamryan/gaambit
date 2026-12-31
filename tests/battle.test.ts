import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIGHTS, ATTACKERS, VICTIMS, quick, type Beat } from "../src/battle-fights.ts";
import { heroes } from "../src/battle-story.ts";
import { START, ROOK, KNIGHT, fromFen, make, parseMove, sqOf, type Move, type Pos } from "../src/chess.ts";

const { CLIPS, MODELS } = JSON.parse(readFileSync(new URL("../tools/battle-assets.json", import.meta.url), "utf8")) as { CLIPS: Record<string, string[]>; MODELS: string[] };
const clips = (size: string) => new Set(Object.entries(CLIPS).filter(([f]) => f.includes(size)).flatMap(([, c]) => c));
const has = { m: clips("medium"), l: clips("large") };

test("every matchup has its own fight, and each one ends", () => {
  const titles = new Set<string>();
  for (const a of ATTACKERS) for (const v of VICTIMS) {
    const f = FIGHTS[a]?.[v];
    assert.ok(f, `${a}x${v} is missing`);
    titles.add(f.title);
    assert.equal(f.beats.filter((b) => b.do === "end").length, 1, f.title);
    assert.equal(f.beats.at(-1)!.do, "end", `${f.title}: the ending comes last`);
    assert.equal(quick(f).at(-1)!.do, "end");
  }
  assert.equal(titles.size, 30, "no two fights share a title");
});
test("fighters only use moves their skeleton has, and only riders charge or leap", () => {
  for (const a of ATTACKERS) for (const v of VICTIMS) for (const b of FIGHTS[a]![v]!.beats as Beat[]) {
    if (!("by" in b)) continue;
    const who = b.by === "a" ? a : v;
    if ("clip" in b) assert.ok(has[who === ROOK ? "l" : "m"].has(b.clip), `${a}x${v}: piece ${who} has no ${b.clip}`);
    if ("at" in b) assert.ok(b.at > 0 && b.at < 2, `${a}x${v}: ${b.clip} has no landing time`);
    if (b.do === "charge" || b.do === "leap") assert.equal(who, KNIGHT, `${a}x${v}`);
  }
});
test("every model file Battle asks for is in the build", () => {
  for (const f of MODELS) assert.ok(readFileSync(new URL(`../public/battle/${f}`, import.meta.url)).length > 0, f);
});
function play(...moves: string[]): { at: ReturnType<typeof heroes>; pos: Pos } {
  const start = fromFen(START); let pos = start; const done: Move[] = [];
  for (const t of moves) { const m = parseMove(pos, t); assert.ok(m, t); done.push(m); pos = make(pos, m); }
  return { at: heroes(start, done), pos };
}
test("a piece earns a name on its second win and keeps it", () => {
  assert.equal(play("e4", "d5", "exd5").at[sqOf("d5")]!.name, "");
  const two = play("e4", "d5", "exd5", "c6", "dxc6").at[sqOf("c6")]!;
  assert.equal(two.wins, 2); assert.match(two.name, /the Bold$/);
  const three = play("e4", "d5", "exd5", "c6", "dxc6", "a6", "cxb7", "a5", "bxa8=Q").at[sqOf("a8")]!;
  assert.equal(three.wins, 4); assert.equal(three.name.split(" ")[0], two.name.split(" ")[0], "promotion keeps the name");
});
test("heroes follow castling, en passant and every piece on the board", () => {
  const c = play("e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "O-O");
  assert.ok(c.at[sqOf("f1")] && c.at[sqOf("g1")] && !c.at[sqOf("h1")] && !c.at[sqOf("e1")]);
  const e = play("e4", "a6", "e5", "d5", "exd6");
  assert.equal(e.at[sqOf("d5")], null); assert.equal(e.at[sqOf("d6")]!.wins, 1);
  for (const g of [c, e]) for (let s = 0; s < 64; s++) assert.equal(!!g.at[s], !!g.pos.b[s], `square ${s}`);
});
