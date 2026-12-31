// Who has beaten whom: follows each piece through the game so a piece with a few wins earns a name. No browser code.
import { colorOf, typeOf, KING, WHITE, type Pos, type Move } from "./chess.ts";

export interface Hero { home: number; color: number; wins: number; name: string }
const FIRST = [ // one per starting square, so a piece keeps its name all game: 16 for each side
  ["Pip", "Wat", "Tilda", "Hob", "Bram", "Nell", "Osric", "Fenn", "Rowan", "Sir Gale", "Father Alder", "Marian", "Aldous", "Father Birch", "Sir Thorne", "Stonewall"],
  ["Rattle", "Clack", "Knuckles", "Shins", "Marrow", "Tibia", "Jawbone", "Crumb", "Old Mortar", "Grim", "Brother Dust", "Vesper", "Mortimer", "Brother Ash", "Hollow", "Gravel"],
];
const RANK = ["", "", "the Bold", "the Feared", "the Unstoppable", "the Legend"];
/** The name a piece has earned: nothing until its second win. */
export const heroName = (h: Hero): string => (h.wins < 2 ? "" : `${FIRST[h.color]![h.home]} ${RANK[Math.min(h.wins, RANK.length - 1)]}`);

/** The hero standing on each square after these moves. Starting pieces are numbered from their first square. */
export function heroes(start: Pos, moves: readonly Move[]): (Hero | null)[] {
  const at: (Hero | null)[] = Array(64).fill(null), n = [0, 0];
  for (let i = 0; i < 64; i++) { // pawns get the first eight names, the rest get the last eight, from either side of the board
    const p = start.b[i]!;
    if (p) { const c = colorOf(p); at[i] = { home: ((typeOf(p) === 1 ? 0 : 8) + (n[c]!++ % 8)) % 16, color: c, wins: 0, name: "" }; }
  }
  for (const m of moves) {
    const h = at[m.from] ?? null, us = colorOf(m.piece);
    at[m.from] = null;
    if (m.flag === 1) at[m.to + (us === WHITE ? 8 : -8)] = null;
    if (m.cap && h) h.wins++;
    at[m.to] = h;
    if (m.flag === 2) { at[m.to - 1] = at[m.to + 1]!; at[m.to + 1] = null; }
    if (m.flag === 3) { at[m.to + 1] = at[m.to - 2]!; at[m.to - 2] = null; }
  }
  for (const h of at) if (h) h.name = heroName(h);
  return at;
}
export const isKing = (p: number): boolean => typeOf(p) === KING;
