// GAAMbit rules and computer player. No drawing, no browser: everything here runs in a test.
// Squares are 0..63 from a8 (0) to h1 (63). Pieces are small numbers: type 1..6 (pawn, knight, bishop, rook, queen, king), +8 for black.
import { Rng } from "./kit/rng.ts";

export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export const WHITE = 0, BLACK = 1;
export interface Pos { b: Int8Array; turn: number; castle: number; ep: number; half: number; full: number }
/** flag: 0 plain, 1 en passant, 2 castle king side, 3 castle queen side, 4 pawn double step */
export interface Move { from: number; to: number; piece: number; cap: number; promo: number; flag: number }

export const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const LETTERS = " pnbrqk";
export const colorOf = (p: number): number => p >> 3;
export const typeOf = (p: number): number => p & 7;
export const sqName = (s: number): string => "abcdefgh"[s & 7]! + (8 - (s >> 3));
export const sqOf = (n: string): number => (n.length === 2 && n >= "a1" && /^[a-h][1-8]$/.test(n) ? (8 - Number(n[1])) * 8 + (n.charCodeAt(0) - 97) : -1);

export function fromFen(fen: string): Pos {
  const [rows = "", turn = "w", castle = "-", ep = "-", half = "0", full = "1"] = fen.trim().split(/\s+/);
  const b = new Int8Array(64);
  let s = 0;
  for (const ch of rows) {
    if (ch === "/") continue;
    if (ch >= "1" && ch <= "8") { s += Number(ch); continue; }
    const t = LETTERS.indexOf(ch.toLowerCase());
    if (t < 1 || s > 63) throw Error(`bad FEN: ${fen}`);
    b[s++] = t | (ch === ch.toLowerCase() ? 8 : 0);
  }
  if (s !== 64) throw Error(`bad FEN: ${fen}`);
  let c = 0;
  if (castle.includes("K")) c |= 1;
  if (castle.includes("Q")) c |= 2;
  if (castle.includes("k")) c |= 4;
  if (castle.includes("q")) c |= 8;
  return { b, turn: turn === "b" ? BLACK : WHITE, castle: c, ep: sqOf(ep), half: Number(half) || 0, full: Number(full) || 1 };
}

export function toFen(p: Pos): string {
  let out = "";
  for (let r = 0; r < 8; r++) {
    let gap = 0;
    for (let f = 0; f < 8; f++) {
      const x = p.b[r * 8 + f]!;
      if (!x) { gap++; continue; }
      if (gap) { out += gap; gap = 0; }
      const l = LETTERS[typeOf(x)]!;
      out += colorOf(x) ? l : l.toUpperCase();
    }
    if (gap) out += gap;
    if (r < 7) out += "/";
  }
  const c = (p.castle & 1 ? "K" : "") + (p.castle & 2 ? "Q" : "") + (p.castle & 4 ? "k" : "") + (p.castle & 8 ? "q" : "");
  return `${out} ${p.turn ? "b" : "w"} ${c || "-"} ${p.ep < 0 ? "-" : sqName(p.ep)} ${p.half} ${p.full}`;
}

const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]] as const;
const KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]] as const;
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const;
const LINE = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

/** Is `sq` attacked by any piece of colour `by`? */
export function attacked(p: Pos, sq: number, by: number): boolean {
  const b = p.b, r = sq >> 3, f = sq & 7, own = by << 3;
  const pr = by === WHITE ? r + 1 : r - 1; // the row an attacking pawn stands on
  if (pr >= 0 && pr < 8) {
    if (f > 0 && b[pr * 8 + f - 1] === (PAWN | own)) return true;
    if (f < 7 && b[pr * 8 + f + 1] === (PAWN | own)) return true;
  }
  for (const [dr, df] of KN) {
    const rr = r + dr, ff = f + df;
    if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b[rr * 8 + ff] === (KNIGHT | own)) return true;
  }
  for (const [dr, df] of KG) {
    const rr = r + dr, ff = f + df;
    if (rr >= 0 && rr < 8 && ff >= 0 && ff < 8 && b[rr * 8 + ff] === (KING | own)) return true;
  }
  for (let d = 0; d < 8; d++) {
    const [dr, df] = d < 4 ? DIAG[d]! : LINE[d - 4]!;
    const slider = d < 4 ? BISHOP : ROOK;
    let rr = r + dr, ff = f + df;
    while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
      const x = b[rr * 8 + ff]!;
      if (x) {
        if (colorOf(x) === by && (typeOf(x) === slider || typeOf(x) === QUEEN)) return true;
        break;
      }
      rr += dr; ff += df;
    }
  }
  return false;
}

export function kingSq(p: Pos, color: number): number {
  return p.b.indexOf(KING | (color << 3));
}
export function inCheck(p: Pos, color = p.turn): boolean {
  const k = kingSq(p, color);
  return k >= 0 && attacked(p, k, color ^ 1);
}

/** Moves that follow how pieces move, before checking whether they leave the king in check. */
export function pseudo(p: Pos, capturesOnly = false): Move[] {
  const out: Move[] = [], b = p.b, us = p.turn, them = us ^ 1;
  const add = (from: number, to: number, piece: number, cap: number, flag = 0, promo = 0) => out.push({ from, to, piece, cap, promo, flag });
  for (let s = 0; s < 64; s++) {
    const x = b[s]!;
    if (!x || colorOf(x) !== us) continue;
    const t = typeOf(x), r = s >> 3, f = s & 7;
    if (t === PAWN) {
      const dir = us === WHITE ? -1 : 1, home = us === WHITE ? 6 : 1, last = us === WHITE ? 0 : 7, nr = r + dir;
      if (nr < 0 || nr > 7) continue;
      const push = (to: number, cap: number, flag = 0) => {
        if (nr === last) for (const pr of [QUEEN, ROOK, BISHOP, KNIGHT]) add(s, to, x, cap, flag, pr);
        else add(s, to, x, cap, flag);
      };
      if (!b[nr * 8 + f] && (!capturesOnly || nr === last)) {
        push(nr * 8 + f, 0);
        if (r === home && !b[(nr + dir) * 8 + f] && !capturesOnly) add(s, (nr + dir) * 8 + f, x, 0, 4);
      }
      for (const df of [-1, 1]) {
        const ff = f + df;
        if (ff < 0 || ff > 7) continue;
        const to = nr * 8 + ff, y = b[to]!;
        if (y && colorOf(y) === them) push(to, y);
        else if (to === p.ep && !y) add(s, to, x, PAWN | (them << 3), 1);
      }
      continue;
    }
    if (t === KNIGHT || t === KING) {
      for (const [dr, df] of t === KNIGHT ? KN : KG) {
        const rr = r + dr, ff = f + df;
        if (rr < 0 || rr > 7 || ff < 0 || ff > 7) continue;
        const y = b[rr * 8 + ff]!;
        if (!y ? !capturesOnly : colorOf(y) === them) add(s, rr * 8 + ff, x, y);
      }
    } else {
      const from = t === ROOK ? 4 : 0, to = t === BISHOP ? 4 : 8;
      for (let d = from; d < to; d++) {
        const [dr, df] = d < 4 ? DIAG[d]! : LINE[d - 4]!;
        let rr = r + dr, ff = f + df;
        while (rr >= 0 && rr < 8 && ff >= 0 && ff < 8) {
          const y = b[rr * 8 + ff]!;
          if (!y) { if (!capturesOnly) add(s, rr * 8 + ff, x, 0); }
          else { if (colorOf(y) === them) add(s, rr * 8 + ff, x, y); break; }
          rr += dr; ff += df;
        }
      }
    }
    if (t === KING && !capturesOnly) {
      const e = us === WHITE ? 60 : 4, rook = ROOK | (us << 3);
      if (s !== e || attacked(p, e, them)) continue;
      if (p.castle & (us === WHITE ? 1 : 4) && !b[e + 1] && !b[e + 2] && b[e + 3] === rook && !attacked(p, e + 1, them) && !attacked(p, e + 2, them)) add(s, e + 2, x, 0, 2);
      if (p.castle & (us === WHITE ? 2 : 8) && !b[e - 1] && !b[e - 2] && !b[e - 3] && b[e - 4] === rook && !attacked(p, e - 1, them) && !attacked(p, e - 2, them)) add(s, e - 2, x, 0, 3);
    }
  }
  return out;
}

const RIGHTS = new Uint8Array(64).fill(15);
RIGHTS[63] = 14; RIGHTS[56] = 13; RIGHTS[60] = 12; RIGHTS[7] = 11; RIGHTS[0] = 7; RIGHTS[4] = 3;

/** The position after a move. The old position is left alone. */
export function make(p: Pos, m: Move): Pos {
  const b = p.b.slice(), us = colorOf(m.piece);
  b[m.from] = 0;
  b[m.to] = m.promo ? m.promo | (us << 3) : m.piece;
  if (m.flag === 1) b[m.to + (us === WHITE ? 8 : -8)] = 0;
  else if (m.flag === 2) { b[m.to + 1] = 0; b[m.to - 1] = ROOK | (us << 3); }
  else if (m.flag === 3) { b[m.to - 2] = 0; b[m.to + 1] = ROOK | (us << 3); }
  return {
    b, turn: us ^ 1,
    castle: p.castle & RIGHTS[m.from]! & RIGHTS[m.to]!,
    ep: m.flag === 4 ? (m.from + m.to) >> 1 : -1,
    half: typeOf(m.piece) === PAWN || m.cap ? 0 : p.half + 1,
    full: p.full + (us === BLACK ? 1 : 0),
  };
}

export function legal(p: Pos, capturesOnly = false): Move[] {
  return pseudo(p, capturesOnly).filter((m) => !inCheck(make(p, m), p.turn));
}

export function perft(p: Pos, depth: number): number {
  if (!depth) return 1;
  let n = 0;
  for (const m of legal(p)) n += perft(make(p, m), depth - 1);
  return n;
}

/** What repeats when a position repeats: pieces, whose turn, castling, en passant. */
export const repKey = (p: Pos): string => toFen(p).split(" ").slice(0, 4).join(" ");

export type Result = "" | "checkmate" | "stalemate" | "fifty" | "repetition" | "material";
/** Is the game over? `seen` is every earlier position's repKey, this one included. */
export function result(p: Pos, seen: readonly string[] = []): Result {
  if (!legal(p).length) return inCheck(p) ? "checkmate" : "stalemate";
  if (p.half >= 100) return "fifty";
  let minors = 0, heavy = false;
  for (const x of p.b) {
    const t = typeOf(x);
    if (t === KNIGHT || t === BISHOP) minors++;
    else if (t === PAWN || t === ROOK || t === QUEEN) heavy = true;
  }
  if (!heavy && minors <= 1) return "material";
  const k = repKey(p);
  if (seen.filter((s) => s === k).length >= 3) return "repetition";
  return "";
}

/** Standard short notation: Nf3, exd5, O-O, e8=Q+, Qg7# */
export function san(p: Pos, m: Move): string {
  let s: string;
  const t = typeOf(m.piece);
  if (m.flag === 2) s = "O-O";
  else if (m.flag === 3) s = "O-O-O";
  else {
    s = t === PAWN ? "" : LETTERS[t]!.toUpperCase();
    if (t !== PAWN) {
      const twins = legal(p).filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      if (twins.length) {
        const n = sqName(m.from);
        if (!twins.some((o) => (o.from & 7) === (m.from & 7))) s += n[0];
        else if (!twins.some((o) => o.from >> 3 === m.from >> 3)) s += n[1];
        else s += n;
      }
    }
    if (m.cap) s += (t === PAWN ? sqName(m.from)[0] : "") + "x";
    s += sqName(m.to);
    if (m.promo) s += "=" + LETTERS[m.promo]!.toUpperCase();
  }
  const after = make(p, m);
  if (inCheck(after)) s += legal(after).length ? "+" : "#";
  return s;
}

/** Find a legal move from "e2e4", "e7e8q" or short notation such as "Nf3". */
export function parseMove(p: Pos, text: string): Move | null {
  const t = text.trim().replace(/[-\s]/g, "");
  const moves = legal(p);
  const co = /^([KQRBN]?)([a-h][1-8])x?([a-h][1-8])=?([QRBN]?)[+#]?$/i.exec(t); // e2e4, e2-e4, Ng1-f3, e7xd8=Q
  if (co) {
    const piece = co[1] ? LETTERS.indexOf(co[1].toLowerCase()) : 0, promo = co[4] ? LETTERS.indexOf(co[4].toLowerCase()) : 0;
    return moves.find((m) => m.from === sqOf(co[2]!.toLowerCase()) && m.to === sqOf(co[3]!.toLowerCase()) && (!piece || typeOf(m.piece) === piece) && (m.promo === promo || (!promo && m.promo === QUEEN))) ?? null;
  }
  const strip = (x: string) => x.replace(/[+#x=]/g, "");
  const want = strip(text.trim().replace(/0/g, "O"));
  return moves.find((m) => strip(san(p, m)) === want) ?? moves.find((m) => strip(san(p, m)).toLowerCase() === want.toLowerCase())
    ?? moves.find((m) => m.promo === QUEEN && strip(san(p, m)).slice(0, -1) === want) ?? told(moves, want); // "a8" on its own makes a queen
}
/** Moves that fit "N1d2" or "axd6": a piece, perhaps the file or row it starts on, and where it goes. */
const fits = (ms: Move[], type: number, from: string, to: number) => ms.filter((x) => x.to === to && typeOf(x.piece) === type && x.flag !== 2 && x.flag !== 3 && [...from].every((c) => sqName(x.from).includes(c)));
function told(moves: Move[], text: string): Move | null {
  const m = /^([KQRBN])([a-h1-8])([a-h][1-8])$/.exec(text), ms = m ? fits(moves, LETTERS.indexOf(m[1]!.toLowerCase()), m[2]!, sqOf(m[3]!)) : [];
  return ms.length === 1 ? ms[0]! : null;
}

const WORD = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];
/** Why a typed move was refused, in words a beginner can use. */
export function whyNot(p: Pos, text: string): string {
  const raw = text.trim(), t = raw.replace(/[-\sx=+#]/g, ""), moves = legal(p);
  const castle = /^[O0]{2,3}$/i.test(t);
  const m = /^([KQRBN]?)([a-h]?[1-8]?)([a-h][1-8])([QRBN]?)$/.exec(t) ?? /^([kqrn]?)([a-h]?[1-8]?)([a-h][1-8])([qrbn]?)$/.exec(t);
  if (!m && !castle) return `I can't read "${raw}". Try e2e4 or Nf3.`;
  if (castle) return "You can't castle that way right now.";
  const from = m![2]!, to = sqOf(m![3]!);
  const type = m![1] ? LETTERS.indexOf(m![1].toLowerCase()) : from.length === 2 ? typeOf(p.b[sqOf(from)]!) : PAWN;
  if (from.length === 2) {
    const there = p.b[sqOf(from)]!;
    if (!there) return `There is nothing on ${from}.`;
    if (colorOf(there) !== p.turn) return `The piece on ${from} isn't yours.`;
    if (typeOf(there) !== type) return `That is a ${WORD[typeOf(there)]} on ${from}, not a ${WORD[type]}.`;
  }
  const can = fits(moves, type, from, to).filter((x) => !x.promo);
  if (from.length < 2 && can.length > 1) { const ways = can.map((x) => san(p, x).replace(/[+#]/g, "")); return `More than one ${WORD[type]} can go to ${m![3]}. Type ${ways.slice(0, -1).join(", ")} or ${ways.at(-1)}.`; }
  const own = p.b[to]!;
  if (own && colorOf(own) === p.turn) return `Your own ${WORD[typeOf(own)]} is on ${m![3]}.`;
  if (inCheck(p)) return `You're in check, and ${raw} doesn't stop it.`;
  const blind = fits(pseudo(p), type, from, to).length > 0;
  return blind ? `${raw} would leave your king in check.` : `${from.length === 2 ? "That" : "No"} ${WORD[type]}${from.length === 1 ? ` on ${/\d/.test(from) ? "row" : "file"} ${from}` : ""} can${from.length === 2 ? "'t" : ""} go to ${m![3]}.`;
}

// ---- The computer player ----
const VALUE = [0, 100, 320, 330, 500, 900, 0];

/** Score in hundredths of a pawn, from the side to move's point of view. */
export function evaluate(p: Pos): number {
  let score = 0, queens = 0, pieces = 0;
  for (const x of p.b) { const t = typeOf(x); if (t === QUEEN) queens++; else if (t > PAWN && t < KING) pieces++; }
  const endgame = queens === 0 || pieces <= 2;
  const asleep = [0, 0]; // knights and bishops still at home, for each side
  if (!endgame) for (const s of [1, 2, 5, 6]) { if (p.b[s] === (KNIGHT | 8) || p.b[s] === (BISHOP | 8)) asleep[1]!++; if (p.b[s + 56] === KNIGHT || p.b[s + 56] === BISHOP) asleep[0]!++; }
  for (let s = 0; s < 64; s++) {
    const x = p.b[s]!;
    if (!x) continue;
    const t = typeOf(x), white = colorOf(x) === WHITE, r = s >> 3, f = s & 7;
    const adv = white ? 6 - r : r - 1; // rows a pawn has walked
    const edge = Math.max(Math.abs(2 * f - 7), Math.abs(2 * r - 7)) >> 1; // 0 in the middle, 3 on the rim
    let v = VALUE[t]!;
    if (t === PAWN) v += (endgame || (f > 1 && f < 6) || adv >= 4 ? adv * 5 : adv ? -4 : 0) + ((f === 3 || f === 4) && adv >= 2 ? 15 : 0) + (adv >= 5 ? 40 : 0);
    else if (t === KNIGHT) v += (3 - edge) * 10 - 15;
    else if (t === BISHOP) v += (3 - edge) * 5;
    else if (t === ROOK) v += (adv === 5 ? 20 : 0) - (!endgame && f !== 0 && f !== 7 && p.b[white ? 60 : 4] === (white ? KING : KING | 8) ? 15 : 0); // rooks stay put until the king has castled
    else if (t === QUEEN) v += (3 - edge) * 2 - ((white ? r === 7 : r === 0) ? 0 : 12 * asleep[white ? 0 : 1]!); // the queen waits for the others
    else if (endgame) v += (3 - edge) * 12;
    else v += (white ? r === 7 : r === 0) ? (f <= 2 || f >= 6 ? 30 : f === 4 ? 12 : 0) : -25 * (white ? 7 - r : r);
    score += white ? v : -v;
  }
  // Bare king: the other side herds it to the edge and brings its own king over, or it never finds the mate.
  const wk = kingSq(p, WHITE), bk = kingSq(p, BLACK);
  if (wk >= 0 && bk >= 0) {
    let wOnly = true, bOnly = true;
    for (const x of p.b) if (x && typeOf(x) !== KING) { if (colorOf(x) === WHITE) wOnly = false; else bOnly = false; }
    if (wOnly !== bOnly) {
      const lone = wOnly ? wk : bk, r = lone >> 3, f = lone & 7;
      const rim = Math.max(Math.abs(2 * f - 7), Math.abs(2 * r - 7)) >> 1;
      const apart = Math.abs((wk >> 3) - (bk >> 3)) + Math.abs((wk & 7) - (bk & 7));
      const herd = rim * 25 + (14 - apart) * 10;
      score += wOnly ? -herd : herd;
    }
  }
  score += (asleep[1]! - asleep[0]!) * 12;
  return p.turn === WHITE ? score : -score;
}

const MATE = 100000;
class OutOfTime extends Error {}
let nodes = 0, deadline = Infinity;
const order = (ms: Move[]) => ms.sort((a, b) => (b.cap ? VALUE[typeOf(b.cap)]! * 10 - VALUE[typeOf(b.piece)]! : 0) + b.promo * 100 - ((a.cap ? VALUE[typeOf(a.cap)]! * 10 - VALUE[typeOf(a.piece)]! : 0) + a.promo * 100));

function quiet(p: Pos, alpha: number, beta: number): number {
  const stand = evaluate(p);
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  for (const m of order(pseudo(p, true))) {
    const n = make(p, m);
    if (inCheck(n, p.turn)) continue;
    const v = -quiet(n, -beta, -alpha);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

function search(p: Pos, depth: number, alpha: number, beta: number, ply: number): number {
  if ((++nodes & 1023) === 0 && Date.now() > deadline) throw new OutOfTime();
  if (p.half >= 100) return 0;
  if (depth <= 0) return quiet(p, alpha, beta);
  let any = false;
  for (const m of order(pseudo(p))) {
    const n = make(p, m);
    if (inCheck(n, p.turn)) continue;
    any = true;
    const v = -search(n, depth - 1, -beta, -alpha, ply + 1);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  if (!any) return inCheck(p) ? -MATE + ply : 0;
  return alpha;
}

/** How each level plays. `slip` is the chance of a careless move, up to `off` worse than the best at a glance; `near` lets it pick among moves almost as good as the best. */
export const LEVELS = [
  { name: "Newcomer", depth: 1, slip: 0.35, off: Infinity, near: 120, ms: 0 },
  { name: "Casual", depth: 2, slip: 0.12, off: 200, near: 20, ms: 0 },
  { name: "Club", depth: 3, slip: 0, off: 0, near: 12, ms: 0 },
  { name: "Expert", depth: 7, slip: 0, off: 0, near: 0, ms: 1500 },
] as const;

/** The computer's move, or null if there is none. Same position, level and rng state give the same move (below Expert, which is timed).
 * `seen` is the repKey of every earlier position, so it can steer away from repeating. */
export function think(p: Pos, level: number, rng: Rng, seen: readonly string[] = []): Move | null {
  let L: { depth: number; slip: number; off: number; near: number; ms: number } = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level))]!;
  const moves = order(legal(p));
  if (!moves.length) return null;
  // Against a bare king every level stops fooling around, or a won game drags on to a draw.
  if (!p.b.some((x) => x && colorOf(x) !== p.turn && typeOf(x) !== KING)) L = { depth: Math.max(L.depth, 3), slip: 0, off: 0, near: 0, ms: L.ms };
  if (L.slip && rng.next() < L.slip) {
    const glance = moves.map((m) => -evaluate(make(p, m))), best = Math.max(...glance); // looks at the board after its move, not at your answer
    const ok = moves.filter((m, i) => glance[i]! >= best - L.off && (L.off === Infinity || m.cap || typeOf(m.piece) < ROOK)); // a slip looks like a mistake, not like a broken machine shuffling its king
    if (ok.length) return rng.pick(ok);
  }
  deadline = L.ms ? Date.now() + L.ms : Infinity;
  nodes = 0;
  let choice: Move[] = [moves[0]!];
  try {
    for (let d = L.ms ? 1 : L.depth; d <= L.depth; d++) {
      let best = -Infinity;
      const scored: [Move, number][] = [];
      for (const m of moves) {
        const after = make(p, m);
        let v = -search(after, d - 1, -MATE * 2, -(best - L.near - 1), 1);
        if (v < MATE - 100 && seen.includes(repKey(after))) v = Math.min(v, 0); // going back to an old position is heading for a draw
        scored.push([m, v]);
        if (v > best) best = v;
      }
      choice = scored.filter(([, v]) => v >= best - L.near).map(([m]) => m);
      const top = scored.reduce((a, c) => (c[1] > a[1] ? c : a))[0];
      moves.splice(moves.indexOf(top), 1); moves.unshift(top); // best first next time round
      if (best > MATE - 100) break;
    }
  } catch (e) {
    if (!(e instanceof OutOfTime)) throw e;
  }
  deadline = Infinity;
  return choice.length > 1 ? rng.pick(choice) : choice[0]!;
}
