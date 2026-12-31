// GAAMbit: one chess game, three ways to play it. Classic (1986 feel), Tutorial (lessons), Modern (motion, sound, talk, two players).
// Rules and the computer player live in chess.ts; lessons in lessons.ts. This file is the screen.
import { FixedLoop, STEP } from "./kit/loop.ts";
import { Rng } from "./kit/rng.ts";
import { START, WHITE, BLACK, PAWN, QUEEN, KING, fromFen, toFen, legal, make, san, parseMove, result, repKey, think, inCheck, kingSq, colorOf, typeOf, sqName, sqOf, LEVELS, type Pos, type Move, type Result } from "./chess.ts";
import { LESSONS } from "./lessons.ts";
import { DUKE, type DukeMoment } from "./duke.ts";
import type { Board3D } from "./board3d.ts";

type Mode = "menu" | "classic" | "tutorial" | "modern";
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ---- pieces, drawn here so there are no picture files ----
const BASE = '<rect x="9" y="36" width="27" height="5" rx="2"/>';
const ART = ["",
  '<circle cx="22.5" cy="13" r="6"/><path d="M15 35Q22.5 12 30 35Z"/>' + BASE,
  '<path d="M14 36C14 26 20 23 18 17L13 19 11 15 20 7 24 4 24 8C31 10 34 20 33 36Z"/><circle cx="20" cy="12" r="1"/>' + BASE,
  '<circle cx="22.5" cy="6" r="2.6"/><path d="M22.5 9C30 15 30 24 26 28L29 36H16L19 28C15 24 15 15 22.5 9Z"/><path d="M22.5 14V22M19 18H26"/>' + BASE,
  '<path d="M12 7h5v4h3.5V7h4v4H28V7h5v9h-3v15h3v5H12v-5h3V16h-3z"/>' + BASE,
  '<path d="M8 14L15 27 16 11 20.5 26 22.5 8 24.5 26 29 11 30 27 37 14 32 36H13Z"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="9" r="2"/><circle cx="22.5" cy="6" r="2"/><circle cx="29" cy="9" r="2"/><circle cx="37" cy="12" r="2"/>' + BASE,
  '<path d="M21 2h3v4h4v3h-4v5h-3V9h-4V6h4z"/><path d="M22.5 14C36 12 38 26 31 36H14C7 26 9 12 22.5 14Z"/>' + BASE,
];
const NAMES = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];
const svg = (p: number) => `<svg viewBox="0 0 45 45" class="${colorOf(p) ? "b" : "w"}" aria-hidden="true">${ART[typeOf(p)]}</svg>`;

// ---- state ----
let mode: Mode = "menu";
let seed = Number(new URLSearchParams(location.search).get("seed")) || 1;
let rng = new Rng(seed);
const fxRng = new Rng(Date.now()); // sparkles and which line Duke says: never changes the game, and different every visit
const bags = new Map<DukeMoment, number[]>();
let pos: Pos = fromFen(START);
let plies: { before: Pos; move: Move; san: string }[] = [];
let seen: string[] = [];
let sel = -1, last: Move | null = null, hint: Move | null = null, over: Result = "";
let level = 1, opp: "cpu" | "friend" = "cpu", thinking = false, thinkTimer = 0;
let promoChoices: Move[] | null = null;
let lessonIdx = 0, stars = new Set<number>(), lessonMoves = 0, lessonDone = false, lessonNote = "";
const lessonsDone = new Set<string>();
let soundOn = true, musicOn = true;
try { for (const id of JSON.parse(localStorage.getItem("gaambit-lessons") ?? "[]") as string[]) lessonsDone.add(id); } catch { /* storage can be blocked; lessons just start fresh */ }

// The computer thinks in a worker so the page never freezes; if workers are blocked it thinks right here instead.
let worker: Worker | null = null, askId = 0;
let watchdog = 0; // a worker that never answers and never errors must not leave the game stuck
let thinkHere: (() => void) | null = null; // what to do if the worker dies: think on this thread instead
try {
  worker = new Worker(new URL("./ai-worker.ts", import.meta.url), { type: "module" });
  worker.onerror = (e) => { e.preventDefault(); worker = null; const f = thinkHere; thinkHere = null; f?.(); }; // attached now: a file that fails to load errors before the first move
} catch { worker = null; }
function stopThinking(): void { clearTimeout(thinkTimer); clearTimeout(watchdog); askId++; thinking = false; thinkHere = null; }
function startThinking(): void {
  thinking = true; render();
  const id = ++askId;
  thinkTimer = window.setTimeout(() => {
    const done = (m: Move | null) => { if (id !== askId) return; clearTimeout(watchdog); thinkHere = null; thinking = false; if (m) play(m); else render(); };
    const here = () => done(think(pos, level, rng, seen));
    if (!worker) return here();
    thinkHere = () => { if (id === askId) here(); };
    worker.onmessage = (e: MessageEvent<{ id: number; move: Move | null; rngState: number }>) => { if (e.data.id !== id) return; rng.state = e.data.rngState; done(e.data.move); };
    watchdog = window.setTimeout(() => { worker?.terminate(); worker = null; thinkHere?.(); }, 20000);
    worker.postMessage({ id, pos, level, rngState: rng.state, seen });
  }, mode === "modern" ? 450 : 150);
}

// ---- the 3D board (Modern). Loaded only when Modern opens, so Classic and Tutorial stay tiny ----
let view3d = true, b3: Board3D | null = null, b3Failed = false, b3Lost = false, animMove: Move | null = null;
const three = () => mode === "modern" && view3d && !!b3 && !b3Lost;
/** Whose chair the camera sits in. When a friend game ends it stays with whoever made the last move. */
const seat = () => (opp === "friend" ? (over ? pos.turn ^ 1 : pos.turn) : WHITE);
async function open3D(): Promise<void> {
  if (b3 || b3Failed) return;
  try {
    const made = (await import("./board3d.ts")).createBoard3D($<HTMLCanvasElement>("gl"));
    made.onCamera = layout3D;
    made.onLost = (lost) => { b3Lost = lost; render(); }; // the graphics card let go: play on the flat board until it is back
    b3 = made;
    new ResizeObserver(() => b3?.resize()).observe($("stage"));
  } catch { b3Failed = true; } // no WebGL here: the flat board still works
  render(); b3?.resize();
}
function layout3D(): void {
  if (!three()) return;
  for (let s = 0; s < 64; s++) {
    const box = b3!.project(s, pos.b[s]!), st = squares[s]!.style;
    st.left = `${box.left}px`; st.top = `${box.top}px`; st.width = `${box.width}px`; st.height = `${box.height}px`; st.zIndex = String(box.z);
  }
}

const cpuTurn = () => mode !== "tutorial" && opp === "cpu" && pos.turn === BLACK && !over;
const sideName = (c: number) => (c === WHITE ? "White" : "Black");

// ---- sound: all made in code ----
let ac: AudioContext | null = null;
function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.12, delay = 0, slideTo = 0): void {
  if (!soundOn) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === "suspended") void ac.resume();
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* no sound is fine */ }
}
function sfx(kind: "move" | "take" | "check" | "win" | "lose" | "bad" | "star"): void {
  if (mode === "classic") { // one voice, like a PC speaker
    if (kind === "bad") tone(180, 0.12, "square", 0.06);
    else if (kind === "win" || kind === "lose") [523, 659, 784].forEach((f, i) => tone(kind === "win" ? f : 900 - f, 0.09, "square", 0.06, i * 0.1));
    else tone(kind === "check" ? 1200 : kind === "take" ? 600 : 880, 0.04, "square", 0.06);
    return;
  }
  if (kind === "move") tone(240, 0.09, "sine", 0.2, 0, 110);
  else if (kind === "take") { tone(330, 0.16, "triangle", 0.22, 0, 70); tone(90, 0.12, "sine", 0.2); }
  else if (kind === "check") { tone(660, 0.1, "triangle", 0.14); tone(880, 0.16, "triangle", 0.14, 0.09); }
  else if (kind === "star") { tone(880, 0.1, "sine", 0.14); tone(1320, 0.18, "sine", 0.12, 0.08); }
  else if (kind === "win") [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, "triangle", 0.14, i * 0.12));
  else if (kind === "lose") [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, "sine", 0.14, i * 0.16));
  else tone(160, 0.14, "sine", 0.14);
}
// Music: a slow four-chord loop of plucked notes. Our own, generated as it plays.
const CHORDS = [[220, 261.6, 329.6, 440], [174.6, 220, 261.6, 349.2], [130.8, 196, 261.6, 329.6], [196, 246.9, 293.7, 392]];
let musicTimer = 0, beat = 0;
// Recorded tracks, one per stage of the game, in public/music. If this list is ever empty, the generated loop below plays instead.
const TRACKS: Record<string, string> = { opening: "music/opening.mp3", middlegame: "music/middlegame.mp3", endgame: "music/endgame.mp3" };
const players = new Map<string, HTMLAudioElement>(), fades = new Map<string, number>();
let nowTrack = "", speaking = false;
const stage = () => { const n = pos.b.reduce((c, x) => c + (x ? 1 : 0), 0); return plies.length < 16 && n >= 28 ? "opening" : n <= 14 ? "endgame" : "middlegame"; };
// iPhones and iPads ignore a page that sets the volume (it always reads 1), so there we can only start and stop.
const canFade = (() => { try { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; } catch { return true; } })();
function fade(name: string, to: number): void {
  const a = players.get(name);
  if (!a) return;
  clearInterval(fades.get(name));
  if (!canFade) { if (!to) a.pause(); return; }
  fades.set(name, window.setInterval(() => {
    const d = to - a.volume;
    if (Math.abs(d) <= 0.02) { a.volume = to; clearInterval(fades.get(name)); if (!to) a.pause(); } else a.volume += Math.sign(d) * 0.02;
  }, 60));
}
function music(): void {
  clearInterval(musicTimer); musicTimer = 0;
  const on = mode === "modern" && musicOn && soundOn && !document.hidden && (canFade || !speaking); // no volume control: stop for Duke instead of dipping
  if (Object.keys(TRACKS).length) { // cross-fade to the track for this stage; quieter while Duke is talking
    const want = on ? stage() : "";
    if (want !== nowTrack) {
      fade(nowTrack, 0); nowTrack = want;
      if (want) {
        let a = players.get(want);
        if (!a) { a = new Audio(new URL(TRACKS[want]!, document.baseURI).href); a.loop = true; a.volume = 0; players.set(want, a); }
        const el = a;
        void a.play().catch(() => { // wants a click first, or the file didn't load: the next move or toggle tries again
          if (el.error) players.delete(want);
          if (nowTrack === want && el.paused) nowTrack = "";
        });
      }
    }
    if (nowTrack) fade(nowTrack, speaking ? 0.1 : 0.32);
    return;
  }
  if (!on) return;
  musicTimer = window.setInterval(() => {
    if (document.hidden) return;
    const chord = CHORDS[(beat >> 3) % 4]!, i = beat % 8;
    if (i === 0) tone(chord[0]! / 2, 1.8, "sine", 0.05);
    tone(chord[[0, 1, 2, 3, 2, 1, 2, 3][i]!]!, 0.5, "triangle", 0.03);
    beat++;
  }, 280);
}

document.addEventListener("visibilitychange", () => { if (document.hidden) voice?.pause(); music(); });

// ---- Duke talks. His lines are in duke.ts; each has a recorded clip in public/voice, named <moment>_<number>.mp3 ----
let voice: HTMLAudioElement | null = null, lastVoice = "", talkingUntil = 0;
/** Small talk waits its turn: it never cuts off a line that is still being said. */
const SMALL = new Set<DukeMoment>(["first", "iTake", "youTake", "iCastle", "youCastle", "idle"]);
function speak(id: string): void {
  voice?.pause(); speaking = false; talkingUntil = 0;
  lastVoice = id;
  if (!soundOn) return;
  talkingUntil = performance.now() + 9000; // longer than any line, in case the clip stalls
  try {
    const a = new Audio(new URL(`voice/${id}.mp3`, document.baseURI).href);
    voice = a; a.volume = 0.95;
    a.onplaying = () => { speaking = true; music(); };
    a.onended = a.onpause = a.onerror = () => { if (voice === a) { speaking = false; talkingUntil = 0; music(); } };
    void a.play().catch(() => { if (voice === a) talkingUntil = 0; /* no sound allowed yet: the words are still on screen */ });
  } catch { /* fine */ }
}
let was3d = false;
let talkLine = "", talkPly = 0, spoke = false;
function say(kind: DukeMoment): void {
  if (mode !== "modern" || opp !== "cpu" || (SMALL.has(kind) && performance.now() < talkingUntil)) return;
  let bag = bags.get(kind);
  if (!bag?.length) { bag = DUKE[kind].map((_, i) => i); for (let i = bag.length - 1; i > 0; i--) { const j = fxRng.int(0, i); [bag[i], bag[j]] = [bag[j]!, bag[i]!]; } bags.set(kind, bag); } // every line once before any repeats
  const n = bag.pop()!;
  talkLine = DUKE[kind][n]!; talkPly = plies.length; spoke = true;
  speak(`${kind}_${n}`);
}

// ---- sparkles on a capture (Modern) ----
const fx = $<HTMLCanvasElement>("fx"), g2 = fx.getContext("2d")!;
let bits: { x: number; y: number; vx: number; vy: number; life: number; c: string }[] = [];
function burst(sq: number, n = 26): void {
  if (mode !== "modern" || three() || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const x = ((sq & 7) + 0.5) / 8, y = ((sq >> 3) + 0.5) / 8;
  for (let i = 0; i < n; i++) {
    const a = fxRng.range(0, Math.PI * 2), v = fxRng.range(0.15, 0.7);
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.2, life: fxRng.range(0.4, 0.9), c: fxRng.pick(["#ffd23f", "#ff7b54", "#8a6cff", "#fff"]) });
  }
}
new FixedLoop(() => {
  for (const b of bits) { b.x += b.vx * STEP; b.y += b.vy * STEP; b.vy += 1.2 * STEP; b.life -= STEP; }
  if (bits.length) bits = bits.filter((b) => b.life > 0);
}, () => {
  const w = fx.clientWidth, d = Math.min(2, devicePixelRatio || 1);
  if (fx.width !== Math.round(w * d)) { fx.width = fx.height = Math.round(w * d); }
  g2.clearRect(0, 0, fx.width, fx.height);
  for (const b of bits) { g2.globalAlpha = Math.min(1, b.life * 2); g2.fillStyle = b.c; g2.fillRect(b.x * fx.width, b.y * fx.height, 5 * d, 5 * d); }
  g2.globalAlpha = 1;
}).start();

// ---- board ----
const board = $("board");
const squares: HTMLButtonElement[] = [];
for (let s = 0; s < 64; s++) {
  const b = document.createElement("button");
  b.className = "sq" + (((s >> 3) + (s & 7)) & 1 ? " d" : "");
  b.dataset.sq = sqName(s);
  b.setAttribute("role", "gridcell");
  b.tabIndex = s === 52 ? 0 : -1; // one Tab stop for the whole board, then the arrow keys
  b.addEventListener("click", () => tap(s));
  b.addEventListener("focus", () => { for (const q of squares) q.tabIndex = q === b ? 0 : -1; });
  board.append(b); squares.push(b);
}

function render(): void {
  document.body.className = mode;
  $("menu").hidden = mode !== "menu";
  $("game").hidden = mode === "menu";
  if (mode === "menu") return;
  const moves = sel >= 0 ? legal(pos).filter((m) => m.from === sel) : [];
  const chk = inCheck(pos) ? kingSq(pos, pos.turn) : -1;
  const in3d = three();
  if ($("stage").classList.toggle("three", in3d) !== was3d) { was3d = in3d; if (!in3d) for (const el of squares) el.style.cssText = ""; else { b3!.side(seat(), true); requestAnimationFrame(() => b3?.resize()); } }
  if (in3d) { b3!.show(pos, { sel, targets: moves.map((m) => m.to), last, check: chk, hint }, animMove); layout3D(); }
  animMove = null;
  $("view").hidden = mode !== "modern" || b3Failed || !b3;
  $("view").textContent = `View: ${view3d ? "3D" : "flat"}`;
  for (let s = 0; s < 64; s++) {
    const el = squares[s]!, p = pos.b[s]!, name = sqName(s);
    const target = moves.some((m) => m.to === s);
    let c = "sq" + (((s >> 3) + (s & 7)) & 1 ? " d" : "");
    if (s === sel) c += " sel";
    if (last && (s === last.from || s === last.to)) c += " last";
    if (target) c += " tg" + (p ? " occ" : "");
    if (s === chk) c += " chk";
    if (hint && (s === hint.from || s === hint.to)) c += " hint";
    if (stars.has(s)) c += " star";
    el.className = c;
    const html = (p ? svg(p) : "") + ((s & 7) === 0 ? `<span class="co r">${name[1]}</span>` : "") + (s >> 3 === 7 ? `<span class="co f">${name[0]}</span>` : "");
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    el.setAttribute("aria-label", `${name}${p ? ` ${sideName(colorOf(p)).toLowerCase()} ${NAMES[typeOf(p)]}` : ""}${stars.has(s) ? " star" : ""}`);
  }
  $("title").textContent = mode === "classic" ? "GAAMbit Classic" : mode === "modern" ? "GAAMbit Modern" : "GAAMbit Tutorial";
  $("play").hidden = mode === "tutorial";
  $("lesson").hidden = mode !== "tutorial";
  $("talk").hidden = !(mode === "modern" && opp === "cpu");
  $("line").textContent = talkLine;
  $("opp-wrap").hidden = mode !== "modern";
  $("music").hidden = mode !== "modern";
  $("cmd").hidden = mode !== "classic";
  $("level").parentElement!.hidden = opp === "friend";
  $("hint").hidden = opp === "friend";
  $("sound").textContent = `Sound: ${soundOn ? "on" : "off"}`; $("sound").setAttribute("aria-pressed", String(soundOn));
  $("music").textContent = `Music: ${musicOn && soundOn ? "on" : "off"}`; $("music").setAttribute("aria-pressed", String(musicOn && soundOn)); ($("music") as HTMLButtonElement).disabled = !soundOn;
  ($("undo") as HTMLButtonElement).disabled = !plies.length || thinking;

  let status: string;
  if (mode === "tutorial") status = lessonDone ? "Lesson complete!" : lessonNote || (stars.size ? `Stars left: ${stars.size}` : "Your move");
  else if (over === "checkmate") status = `Checkmate. ${sideName(pos.turn ^ 1)} wins.`;
  else if (over) status = "Draw: " + ({ stalemate: "stalemate", fifty: "fifty moves without progress", repetition: "same position three times", material: "not enough pieces to win" } as Record<string, string>)[over];
  else if (thinking) status = "Black is thinking…";
  else status = `${sideName(pos.turn)} to move${chk >= 0 ? " — check!" : ""}`;
  $("status").textContent = status;

  $("moves").innerHTML = plies.reduce((h, p, i) => h + (i % 2 ? "" : `<i>${i / 2 + 1}.</i>`) + `<span>${p.san}</span>`, "");
  $("moves").scrollTop = 1e6;

  const wasPromo = !$("promo").hidden, focusWas = document.activeElement;
  $("promo").hidden = !promoChoices;
  if (promoChoices) $("promo").lastElementChild!.innerHTML = promoChoices.map((m, i) => `<button data-i="${i}" aria-label="${NAMES[m.promo]}">${svg(m.promo | (colorOf(m.piece) << 3))}</button>`).join("");
  if (promoChoices && !wasPromo) $("promo").querySelector("button")!.focus({ preventScroll: true });
  if ((wasPromo && !promoChoices && (focusWas === document.body || $("promo").contains(focusWas))) || (focusWas === $("undo") && ($("undo") as HTMLButtonElement).disabled)) squares.find((q) => q.tabIndex === 0)!.focus({ preventScroll: true }); // never drop the keyboard at the top of the page
  $("over").hidden = !over;
  if (over) {
    const won = over === "checkmate" && (opp === "friend" || pos.turn === BLACK);
    $("over-msg").textContent = over === "checkmate" ? (opp === "cpu" ? (won ? "You win!" : "Checkmate") : `${sideName(pos.turn ^ 1)} wins!`) : "Draw";
    $("over-sub").textContent = "";
  }

  if (mode === "tutorial") {
    const L = LESSONS[lessonIdx]!;
    $("l-title").textContent = `${lessonIdx + 1}. ${L.title}`;
    $("l-text").textContent = lessonDone ? L.done : L.text;
    $("steps").innerHTML = LESSONS.map((x, i) => `<button data-l="${i}" class="${lessonsDone.has(x.id) ? "ok" : ""}${i === lessonIdx ? " on" : ""}" aria-label="Lesson ${i + 1}: ${x.title}${lessonsDone.has(x.id) ? ", done" : ""}">${i + 1}</button>`).join("");
    $("next").hidden = !lessonDone;
    $("next").textContent = lessonIdx === LESSONS.length - 1 ? "Play a real game" : "Next lesson";
  }
}

function slide(m: Move): void {
  if (mode === "classic" || three() || matchMedia("(prefers-reduced-motion: reduce)").matches) return; // 1986 pieces just appear
  const piece = squares[m.to]!.querySelector("svg"), size = squares[0]!.clientWidth;
  piece?.animate([{ transform: `translate(${((m.from & 7) - (m.to & 7)) * size}px,${((m.from >> 3) - (m.to >> 3)) * size}px)` }, { transform: "none" }], { duration: mode === "modern" ? 240 : 160, easing: "cubic-bezier(.2,.8,.3,1)" });
}

// ---- playing ----
function tap(s: number): void {
  if (mode === "menu" || over || thinking || lessonDone || promoChoices || cpuTurn()) return;
  const moves = sel >= 0 ? legal(pos).filter((m) => m.from === sel && m.to === s) : [];
  if (moves.length > 1) { promoChoices = moves; render(); return; }
  if (moves.length) { play(moves[0]!); return; }
  const p = pos.b[s]!, only = mode === "tutorial" ? LESSONS[lessonIdx]!.only : 0;
  sel = p && colorOf(p) === pos.turn && s !== sel && (!only || typeOf(p) === only) ? s : -1;
  render();
  if (sel >= 0 && !legal(pos).some((m) => m.from === sel)) $("status").textContent = `That ${NAMES[typeOf(pos.b[sel]!)]} has no moves right now.`;
}

function play(m: Move): void {
  const before = pos, text = san(pos, m);
  pos = make(pos, m);
  sel = -1; hint = null; last = m; promoChoices = null; lessonNote = "";
  if (mode === "tutorial") { afterLessonMove(m); return; }
  plies.push({ before, move: m, san: text });
  seen.push(repKey(pos));
  over = result(pos, seen);
  const mine = opp === "friend" || colorOf(m.piece) === WHITE, loser = kingSq(pos, pos.turn);
  spoke = false;
  if (m.cap) burst(m.to);
  if (over === "checkmate") { sfx(mine ? "win" : "lose"); say(mine ? "lose" : "win"); burst(loser, 60); }
  else if (over) { sfx("check"); say("draw"); }
  else if (inCheck(pos)) { sfx("check"); say(mine ? "youCheck" : "iCheck"); }
  else {
    sfx(m.cap ? "take" : "move");
    if (m.promo) say(mine ? "youPromote" : "iPromote");
    else if (typeOf(m.cap) === QUEEN) say(mine ? "youTakeQueen" : "iTakeQueen");
    else if (m.cap) say(mine ? "youTake" : "iTake");
    else if (m.flag === 2 || m.flag === 3) say(mine ? "youCastle" : "iCastle");
    else if (plies.length === 1) say("first");
  }
  if (!spoke && !mine && plies.length - talkPly >= 6) say("idle"); // Duke fills a long silence, on his own move
  else if (!spoke && plies.length - talkPly >= 3 && performance.now() > talkingUntil) talkLine = ""; // and an old remark doesn't hang over quiet moves
  animMove = m;
  render(); slide(m);
  if (three()) { if (over === "checkmate") b3!.celebrate(loser); else if (opp === "friend" && !over) b3!.side(pos.turn); }
  music();
  if (cpuTurn()) startThinking();
}

function newGame(): void {
  stopThinking();
  rng = new Rng(seed);
  pos = fromFen(START); plies = []; seen = [repKey(pos)];
  sel = -1; last = null; hint = null; over = ""; promoChoices = null; stars = new Set(); talkLine = ""; lessonDone = false; lessonNote = "";
  voice?.pause();
  say("hello");
  b3?.side(WHITE, true);
  music();
  render();
}

function takeBack(): void {
  if (thinking || !plies.length) return;
  promoChoices = null;
  for (let n = opp === "cpu" && pos.turn === WHITE && plies.length > 1 ? 2 : 1; n > 0 && plies.length; n--) { pos = plies.pop()!.before; seen.pop(); }
  over = ""; sel = -1; hint = null; last = plies.at(-1)?.move ?? null;
  say("back"); sfx("move"); render();
  if (three() && opp === "friend") b3!.side(pos.turn);
  music();
  if (cpuTurn()) startThinking();
}

function startLesson(i: number): void {
  lessonIdx = Math.max(0, Math.min(LESSONS.length - 1, i));
  const L = LESSONS[lessonIdx]!;
  pos = fromFen(L.fen);
  stars = new Set((L.stars ?? []).map(sqOf));
  lessonMoves = 0; lessonDone = false; lessonNote = ""; sel = -1; last = null; hint = null; over = ""; promoChoices = null; plies = [];
  render();
}
function afterLessonMove(m: Move): void {
  const L = LESSONS[lessonIdx]!;
  lessonMoves++;
  let ok: boolean;
  if (L.goal) {
    const replies = legal(pos), hangs = replies.some((r) => r.to === m.to);
    ok = inCheck(pos) && (L.goal === "check" ? !hangs : !replies.length);
    if (!ok) { // put it back and let them try again
      sfx("bad");
      const note = !inCheck(pos) ? (replies.length ? (L.goal === "mate" ? "Not checkmate yet. Try again." : "That move doesn't attack the king. Try again.") : "That's stalemate: the king isn't in check but has no move, so the game is a draw. Try again.")
        : L.goal === "mate" ? "That's check, but the king can still escape. Try again." : "That is check, but the king just takes your queen. Find a safe square.";
      startLesson(lessonIdx); lessonNote = note; render(); return;
    }
  } else {
    if (stars.delete(m.to)) { sfx("star"); burst(m.to, 14); } else sfx("move");
    pos.turn = WHITE; pos.ep = -1; // nobody plays against you in a moving lesson
    ok = stars.size === 0;
    if (!ok && !legal(pos).some((x) => !L.only || typeOf(x.piece) === L.only)) { const note = L.stuck ?? "That piece is stuck. Let's start this one over."; sfx("bad"); startLesson(lessonIdx); lessonNote = note; render(); return; }
  }
  if (ok) {
    lessonDone = true; lessonsDone.add(L.id); sfx("win");
    try { localStorage.setItem("gaambit-lessons", JSON.stringify([...lessonsDone])); } catch { /* fine */ }
  }
  render(); slide(m);
}

function go(m: Mode): void {
  stopThinking();
  mode = m;
  if (m !== "modern") { opp = "cpu"; voice?.pause(); }
  ($("opp") as HTMLSelectElement).value = opp;
  if (m === "tutorial") { const first = LESSONS.findIndex((l) => !lessonsDone.has(l.id)); startLesson(first < 0 ? 0 : first); }
  else if (m !== "menu") newGame();
  else render();
  if (m === "modern") void open3D();
  music();
  scrollTo(0, 0);
}

// ---- buttons ----
const levelSel = $<HTMLSelectElement>("level");
levelSel.innerHTML = LEVELS.map((l, i) => `<option value="${i}">${i + 1}. ${l.name}</option>`).join("");
levelSel.value = String(level);
levelSel.addEventListener("change", () => { level = Number(levelSel.value); });
$("opp").addEventListener("change", (e) => { opp = (e.target as HTMLSelectElement).value === "friend" ? "friend" : "cpu"; newGame(); });
$("play-classic").addEventListener("click", () => go("classic"));
$("play-tutorial").addEventListener("click", () => go("tutorial"));
$("play-modern").addEventListener("click", () => go("modern"));
$("back").addEventListener("click", () => go("menu"));
$("new").addEventListener("click", newGame);
$("again").addEventListener("click", newGame);
$("undo").addEventListener("click", takeBack);
$("hint").addEventListener("click", () => {
  if (over || thinking || cpuTurn() || promoChoices) return;
  hint = think(pos, 2, new Rng(1)); sel = -1; say("hint"); render();
});
$("sound").addEventListener("click", () => { soundOn = !soundOn; if (!soundOn) voice?.pause(); music(); render(); });
$("music").addEventListener("click", () => { musicOn = !musicOn; music(); render(); });
$("steps").addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (b) startLesson(Number(b.dataset.l)); });
$("view").addEventListener("click", () => { view3d = !view3d; render(); });
$("retry").addEventListener("click", () => startLesson(lessonIdx));
$("next").addEventListener("click", () => (lessonIdx === LESSONS.length - 1 ? go("classic") : startLesson(lessonIdx + 1)));
$("promo").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  const m = b && promoChoices?.[Number(b.dataset.i)];
  if (m) play(m); else if (!b) { promoChoices = null; sel = -1; render(); }
});
$("cmd").addEventListener("submit", (e) => {
  e.preventDefault();
  const box = $<HTMLInputElement>("cmd-in");
  if (over || thinking || cpuTurn() || !box.value.trim()) return;
  const m = parseMove(pos, box.value);
  if (m) { box.value = ""; play(m); } else { sfx("bad"); $("status").textContent = `"${box.value}" isn't a legal move here.`; box.select(); }
});
// In 3D a person clicks the piece they see, and its head is drawn over the square behind it. So ask the picture what
// is under the pointer, and that piece always wins: never play a move to a square hidden behind the piece you clicked.
board.addEventListener("click", (e) => {
  if (!three() || e.detail === 0) return; // keyboard "clicks" go to the focused button as usual
  if (b3!.turning) { e.stopPropagation(); return; } // the board is swinging round: what you aimed at has moved
  const box = board.getBoundingClientRect(), seenSq = b3!.pick(e.clientX - box.left, e.clientY - box.top);
  const btn = (e.target as HTMLElement).closest<HTMLElement>(".sq"), btnSq = btn ? sqOf(btn.dataset.sq!) : -1;
  if (seenSq < 0 || seenSq === btnSq) return;
  const canGo = (s: number) => legal(pos).some((m) => m.from === s);
  if (sel < 0 && btnSq >= 0 && !canGo(seenSq) && canGo(btnSq)) return; // a boxed-in king's head over the pawn you want
  e.stopPropagation();
  tap(seenSq);
}, true);
board.addEventListener("keydown", (e) => {
  const d = ({ ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key], at = squares.indexOf(document.activeElement as HTMLButtonElement);
  if (!d || at < 0) return;
  const to = at + (three() && opp === "friend" && pos.turn === BLACK ? -d : d); // from Black's chair, up is the other way
  if (to >= 0 && to < 64 && (Math.abs(d) === 8 || to >> 3 === at >> 3)) squares[to]!.focus();
  e.preventDefault();
});
addEventListener("keydown", (e) => { if (e.key === "Escape") { if (promoChoices) promoChoices = null; sel = -1; render(); } });

// ---- the test hook every studio game has ----
declare global { interface Window { __GAME__: unknown } }
window.__GAME__ = {
  ready: true,
  seed(n: number) { seed = n; fxRng.state = n >>> 0; bags.clear(); if (mode === "tutorial") startLesson(0); else if (mode !== "menu") newGame(); else rng = new Rng(n); },
  state: () => ({
    mode, turn: pos.turn === WHITE ? "w" : "b", ply: plies.length, fen: toFen(pos), over: !!over, result: over, check: inCheck(pos), thinking,
    level, opp, sel: sel < 0 ? "" : sqName(sel), pieces: pos.b.reduce((n, x) => n + (x ? 1 : 0), 0), lastMove: plies.at(-1)?.san ?? "",
    lesson: lessonIdx, stars: stars.size, lessonMoves, lessonDone, lessonsDone: lessonsDone.size, promo: !!promoChoices, talk: talkLine, view: three() ? "3d" : "flat", sound: soundOn, music: musicOn && (!!musicTimer || !!nowTrack), track: nowTrack, voice: lastVoice,
  }),
  debug: {
    position(fen: string) { stopThinking(); b3?.side(WHITE, true); pos = fromFen(fen); plies = []; seen = [repKey(pos)]; over = result(pos, seen); sel = -1; last = null; render(); },
    lesson(i: number) { mode = "tutorial"; startLesson(i); },
    kings: () => [kingSq(pos, WHITE), kingSq(pos, BLACK)].map(sqName), pawn: PAWN, king: KING,
  },
};
render();
