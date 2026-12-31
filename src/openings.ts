// Opening names and the computer's opening book: common first moves and what they are called. Plain chess knowledge, written out by hand.
// Each line is [moves, name]. The computer follows a line for its first few moves; the name shown is the longest line played so far.
import type { Rng } from "./kit/rng.ts";

export const OPENINGS: readonly (readonly [string, string])[] = [
  ["e4", "King's Pawn"],
  ["e4 e5", "Open Game"],
  ["e4 e5 Nf3 Nc6 Bc4", "Italian Game"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O", "Italian Game: Quiet Italian"],
  ["e4 e5 Nf3 Nc6 Bc4 Bc5 b4", "Evans Gambit"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6", "Two Knights Defense"],
  ["e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6", "Two Knights Defense: Quiet Line"],
  ["e4 e5 Nf3 Nc6 Bb5", "Ruy Lopez"],
  ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6", "Ruy Lopez: Closed"],
  ["e4 e5 Nf3 Nc6 Bb5 Nf6", "Ruy Lopez: Berlin Defense"],
  ["e4 e5 Nf3 Nc6 d4 exd4 Nxd4", "Scotch Game"],
  ["e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4", "Scotch Four Knights"],
  ["e4 e5 Nf3 Nc6 Nc3 Nf6", "Four Knights Game"],
  ["e4 e5 Nf3 Nf6", "Petrov's Defense"],
  ["e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5", "Petrov's Defense: Classical"],
  ["e4 e5 Nf3 d6", "Philidor Defense"],
  ["e4 e5 f4", "King's Gambit"],
  ["e4 e5 f4 exf4 Nf3", "King's Gambit Accepted"],
  ["e4 e5 Nc3", "Vienna Game"],
  ["e4 e5 Bc4", "Bishop's Opening"],
  ["e4 e5 d4 exd4 Qxd4", "Center Game"],
  ["e4 e5 Qh5", "Wayward Queen Attack"],
  ["e4 c5", "Sicilian Defense"],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6", "Sicilian Defense: Najdorf"],
  ["e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6", "Sicilian Defense: Dragon"],
  ["e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 d6", "Sicilian Defense: Classical"],
  ["e4 c5 c3", "Sicilian Defense: Alapin"],
  ["e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6", "Sicilian Defense: Closed"],
  ["e4 e6", "French Defense"],
  ["e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7", "French Defense: Classical"],
  ["e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6", "French Defense: Advance"],
  ["e4 e6 d4 d5 exd5 exd5", "French Defense: Exchange"],
  ["e4 c6", "Caro-Kann Defense"],
  ["e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6", "Caro-Kann Defense: Classical"],
  ["e4 c6 d4 d5 e5 Bf5", "Caro-Kann Defense: Advance"],
  ["e4 d5", "Scandinavian Defense"],
  ["e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6", "Scandinavian Defense: Main Line"],
  ["e4 d6 d4 Nf6 Nc3 g6", "Pirc Defense"],
  ["e4 g6", "Modern Defense"],
  ["e4 Nf6", "Alekhine's Defense"],
  ["d4", "Queen's Pawn"],
  ["d4 d5", "Closed Game"],
  ["d4 d5 c4", "Queen's Gambit"],
  ["d4 d5 c4 e6", "Queen's Gambit Declined"],
  ["d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6", "Queen's Gambit Declined: Main Line"],
  ["d4 d5 c4 dxc4", "Queen's Gambit Accepted"],
  ["d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5", "Queen's Gambit Accepted: Classical"],
  ["d4 d5 c4 c6", "Slav Defense"],
  ["d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5", "Slav Defense: Czech"],
  ["d4 d5 Bf4", "London System"],
  ["d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6", "London System: Main Line"],
  ["d4 d5 Nf3 Nf6 e3", "Colle System"],
  ["d4 Nf6", "Indian Defense"],
  ["d4 Nf6 c4 g6", "King's Indian Defense"],
  ["d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5", "King's Indian Defense: Classical"],
  ["d4 Nf6 c4 g6 Nc3 d5", "Grünfeld Defense"],
  ["d4 Nf6 c4 e6 Nc3 Bb4", "Nimzo-Indian Defense"],
  ["d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5", "Nimzo-Indian Defense: Main Line"],
  ["d4 Nf6 c4 e6 Nf3 b6", "Queen's Indian Defense"],
  ["d4 Nf6 c4 c5 d5", "Benoni Defense"],
  ["d4 f5", "Dutch Defense"],
  ["c4", "English Opening"],
  ["c4 e5 Nc3 Nf6 Nf3 Nc6", "English Opening: Four Knights"],
  ["c4 c5", "English Opening: Symmetrical"],
  ["Nf3", "Réti Opening"],
  ["Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7", "King's Indian Attack"],
  ["b3", "Larsen's Opening"],
  ["f4", "Bird's Opening"],
  ["g4", "Grob's Attack"],
];
const LINES = OPENINGS.map(([moves, name]) => ({ moves: moves.split(" "), name }));
const plain = (san: string) => san.replace(/[+#]/g, "");

/** What this game's opening is called so far, or "" before the first move and for moves with no name. */
export function openingName(sans: readonly string[]): string {
  let best = "", len = 0;
  for (const l of LINES) if (l.moves.length > len && l.moves.length <= sans.length && l.moves.every((m, i) => m === plain(sans[i]!))) { best = l.name; len = l.moves.length; }
  return best;
}

/** How many half-moves each computer level knows by heart. */
export const BOOK_DEPTH = [3, 8, 10, 12] as const;
/** The first moves the computer likes to open with, and the replies it avoids: named openings that are jokes or need knowing. */
const SKIP = new Set(["Wayward Queen Attack", "Grob's Attack", "Bird's Opening", "Larsen's Opening", "Center Game", "King's Gambit", "King's Gambit Accepted", "Evans Gambit"]);
/** A book move in short notation, or "" when the game has left the book. Every different next move is equally likely. */
export function bookMove(sans: readonly string[], level: number, rng: Rng): string {
  if (sans.length >= (BOOK_DEPTH[level] ?? 0)) return "";
  const next = [...new Set(LINES.filter((l) => !SKIP.has(l.name) && l.moves.length > sans.length && sans.every((s, i) => plain(s) === l.moves[i])).map((l) => l.moves[sans.length]!))];
  return next.length ? rng.pick(next) : "";
}
