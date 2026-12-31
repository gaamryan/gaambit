// Battle mode's stage: the board, the two armies, and the director that walks them about and acts out the fights.
// The move is already made in chess.ts before anything here starts. A show that is skipped, or that breaks, just
// ends with every piece put where the position says, so nothing here can change the game.
import * as THREE from "three";
import { Rng } from "./kit/rng.ts";
import { WHITE, BLACK, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, attacked, colorOf, typeOf, inCheck, kingSq, type Pos, type Move, type Result } from "./chess.ts";
import type { Board3D, Box, Marks } from "./board3d.ts";
import { Cast, Actor, HEIGHT3, crown } from "./battle-cast.ts";
import { FIGHTS, quick, type Beat, type Who, type React, type Ending } from "./battle-fights.ts";
import type { Hero } from "./battle-story.ts";
import type { BattleSound } from "./battle-sfx.ts";

export type FightSpeed = "full" | "quick" | "off";
export interface Scene { over: Result; heroes: (Hero | null)[]; before: (Hero | null)[] }
export interface BattleStage extends Omit<Board3D, "celebrate"> {
  show(pos: Pos, marks: Marks, move?: Move | null, scene?: Scene): void;
  speed: FightSpeed;
  /** Runs once nothing is being acted out (now, if that is already so). */
  whenIdle(fn: () => void): void;
  /** Stop the show and put every piece where it belongs. */
  skip(): void;
  /** Act out one matchup from the album, then put the game back. */
  replay(attacker: number, victim: number): void;
  readonly caption: string;
  /** For tests: stop the clock, then move it by hand. */
  step(dt: number, draw: boolean): void;
  onCaption: () => void;
}
const X = (s: number) => (s & 7) - 3.5, Z = (s: number) => (s >> 3) - 3.5;
const forward = (color: number) => (color === WHITE ? Math.PI : 0);
/** How a piece stands on its own square: the riders turn a little, so the horse shows. */
const stance = (color: number, type: number) => forward(color) + (type === KNIGHT ? 0.6 : 0);
const turn = (from: number, to: number) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const smooth = (t: number) => t * t * (3 - 2 * t);

export async function createBattle(canvas: HTMLCanvasElement, sound: (s: BattleSound, vol?: number) => void, progress: (done: number, all: number) => void): Promise<BattleStage> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const cast = await Cast.load(new URL("battle/", document.baseURI).href, progress).catch((e) => { renderer.dispose(); throw Object.assign(new Error("A battle model did not download", { cause: e }), { name: "NotDownloaded" }); });
  const small = matchMedia("(pointer: coarse)").matches, calm = matchMedia("(prefers-reduced-motion: reduce)");
  const rng = new Rng(11);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100), seat = new THREE.PerspectiveCamera(34, 1, 0.1, 100); // seat: the player's own view, which the square buttons follow even while the camera is away at a fight
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x4a3a5e, 2.1));
  const sun = new THREE.DirectionalLight(0xffe2b8, 2.6);
  sun.position.set(-6, 10, 5); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 26 });
  scene.add(sun);
  const spell = new THREE.PointLight(0x7fd0ff, 0, 5); scene.add(spell); // stays on at zero: adding a light mid-game stops the picture

  // ---- the field ----
  const mat = (color: number, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 9), mat(0x5a4a42)); rim.position.y = -0.31; rim.receiveShadow = true; scene.add(rim);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.35 })); table.rotation.x = -Math.PI / 2; table.position.y = -0.6; table.receiveShadow = true; scene.add(table);
  const tile = new THREE.PlaneGeometry(0.985, 0.985).rotateX(-Math.PI / 2), light = mat(0xe3d2a6), dark = mat(0x7d9a5a);
  for (const [m, odd] of [[light, 0], [dark, 1]] as const) {
    const inst = new THREE.InstancedMesh(tile, m, 32), at = new THREE.Matrix4(); let n = 0;
    for (let s = 0; s < 64; s++) if ((((s >> 3) + (s & 7)) & 1) === odd) inst.setMatrixAt(n++, at.makeTranslation(X(s), 0, Z(s)));
    inst.receiveShadow = true; scene.add(inst);
  }
  const forWhite = new THREE.Group(), forBlack = new THREE.Group(); forBlack.visible = false; scene.add(forWhite, forBlack);
  for (let i = 0; i < 8; i++) for (const turned of [false, true]) for (const file of [true, false]) {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!; g.fillStyle = "#f2dfb8"; g.font = "700 42px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(file ? "abcdefgh"[i]! : String(8 - i), 32, 34);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })), k = turned ? -4.26 : 4.26;
    m.position.set(file ? i - 3.5 : -k, 0.002, file ? k : i - 3.5); if (turned) m.rotation.y = Math.PI;
    (turned ? forBlack : forWhite).add(m);
  }
  const flat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const M = { last: flat(0xffd23f, 0.42), sel: flat(0xffd23f, 0.85), check: flat(0xff3b3b, 0.85), hint: flat(0x4de3a0, 0.8), dot: flat(0x1a1020, 0.5) };
  const marks: THREE.Mesh[] = [], dots: THREE.Mesh[] = [], rings: THREE.Mesh[] = [];
  const dotG = new THREE.CircleGeometry(0.17, 24).rotateX(-Math.PI / 2), ringG = new THREE.RingGeometry(0.4, 0.49, 32).rotateX(-Math.PI / 2);
  for (let s = 0; s < 64; s++) for (const [list, geo, m, y] of [[marks, tile, M.last, 0.004], [dots, dotG, M.dot, 0.012], [rings, ringG, M.dot, 0.012]] as const) {
    const o = new THREE.Mesh(geo, m); o.position.set(X(s), y, Z(s)); o.visible = false; scene.add(o); list.push(o);
  }

  // ---- the armies ----
  const baseG = new THREE.CircleGeometry(0.36, 28).rotateX(-Math.PI / 2), rimG = new THREE.RingGeometry(0.31, 0.37, 28).rotateX(-Math.PI / 2), starG = new THREE.SphereGeometry(0.045, 8, 6);
  const baseM = [flat(0x2f6fd6, 0.45), flat(0x8c1f33, 0.55)], rimM = [flat(0xffffff, 0.9), flat(0x2a0a12, 0.9)], starM = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x7a5200, roughness: 0.4 });
  const proxyG = new THREE.CylinderGeometry(0.24, 0.24, 1, 8).translate(0, 0.5, 0), proxyM = new THREE.MeshBasicMaterial();
  let at: (Actor | null)[] = Array(64).fill(null), extras: Actor[] = [], offstage: (Actor | null)[] | null = null; // offstage: the real game, while the album plays a fight
  let current: Pos | null = null, story: (Hero | null)[] = Array(64).fill(null);
  function spawn(piece: number, x: number, z: number): Actor {
    const a = cast.spawn(piece);
    a.root.position.set(x, 0, z); a.root.rotation.y = stance(a.color, a.type);
    const base = new THREE.Group(); base.name = "base";
    const disc = new THREE.Mesh(baseG, baseM[a.color]), ring = new THREE.Mesh(rimG, rimM[a.color]); disc.position.y = 0.006; ring.position.y = 0.008; base.add(disc, ring); a.root.add(base);
    const proxy = new THREE.Mesh(proxyG, proxyM); proxy.visible = false; proxy.name = "proxy"; proxy.scale.set(a.rig === "l" ? 1.3 : 1, HEIGHT3[a.type]! * 0.72, a.rig === "l" ? 1.3 : 1); /* short of the hat, so the back row does not steal clicks meant for the pawns behind it */ proxy.userData.actor = a; a.root.add(proxy);
    scene.add(a.root);
    return a;
  }
  /** Gold studs on the base: one for each win. */
  function medals(a: Actor, wins: number): void {
    const base = a.root.getObjectByName("base");
    if (!base || base.userData.wins === wins) return;
    base.userData.wins = wins;
    for (const o of base.children.filter((c) => c.name === "star")) o.removeFromParent();
    for (let i = 0; i < Math.min(wins, 7); i++) { const o = new THREE.Mesh(starG, starM), t = (i - (Math.min(wins, 7) - 1) / 2) * 0.42; o.name = "star"; o.position.set(Math.sin(t) * 0.37, 0.04, -Math.cos(t) * 0.37); base.add(o); }
  }
  function remove(a: Actor): void { a.free(); scene.remove(a.root); }
  function rebuild(): void {
    for (const a of at) if (a) remove(a);
    at = Array(64).fill(null);
    if (current) for (let s = 0; s < 64; s++) if (current.b[s]) at[s] = spawn(current.b[s]!, X(s), Z(s));
    settle();
  }
  /** Everyone at home, at rest, and looking worried if they should. */
  function settle(): void {
    if (!current) return;
    const chk = inCheck(current) ? kingSq(current, current.turn) : -1;
    for (let s = 0; s < 64; s++) {
      const a = at[s];
      if (!a) continue;
      const them = a.color ^ 1, mood = over ? "" : s === chk ? "panic" : a.type !== KING && attacked(current, s, them) && !attacked(current, s, a.color) ? "nervous" : "";
      a.root.position.set(X(s), 0, Z(s)); a.root.rotation.set(0, stance(a.color, a.type), 0); a.body.position.set(0, 0, 0); a.body.rotation.set(0, 0, 0); a.body.scale.set(1, 1, 1); a.root.visible = true; a.gallop = 0;
      if (a.mood !== mood || a.acting) { a.mood = mood; a.acting = false; if (!seated) { a.rest(); if (calm.matches) a.mixer.update(0.5); } }
      medals(a, story[s]?.wins ?? 0);
    }
  }

  // ---- the clock: scripts wait on this, never on real time, so pausing the page pauses the show ----
  let waits: { t: number; done: () => void }[] = [], tweens: { t: number; dur: number; step: (k: number) => void; done: () => void }[] = [];
  const wait = (t: number) => new Promise<void>((done) => waits.push({ t, done }));
  const tween = (dur: number, step: (k: number) => void) => new Promise<void>((done) => tweens.push({ t: 0, dur: Math.max(0.001, dur), step, done }));
  let run = 0, staging = false, over: Result = "", seated = false, idlers: (() => void)[] = [], caption = "", shake = 0, slow = 1;
  function say(text: string): void { if (caption !== text) { caption = text; api.onCaption(); } }
  function finish(): void { // the end of every show, however it ended
    waits = []; tweens = []; run++; staging = false; slow = 1; shake = 0; spell.intensity = 0;
    for (const e of extras) remove(e); extras = [];
    if (offstage) { at = offstage; offstage = null; }
    for (const p of props) scene.remove(p); props = [];
    for (const a of at) if (a) a.root.visible = true;
    focus = null; say("");
    const wrong = !current || at.some((a, s) => (a?.piece ?? 0) !== current!.b[s]);
    if (wrong) rebuild(); else settle();
    const f = idlers; idlers = []; for (const fn of f) fn();
  }
  function perform(script: () => Promise<void>): void {
    const mine = ++run; staging = true;
    script().then(() => { if (mine === run) finish(); }, (e) => { console.warn("Battle: show cut short", e); if (mine === run) { rebuild(); finish(); } });
  }

  // ---- effects ----
  let props: THREE.Object3D[] = [];
  const prop = <T extends THREE.Object3D>(o: T): T => { props.push(o); scene.add(o); return o; };
  const MAX = 260, bitPos = new Float32Array(MAX * 3).fill(-99), bitCol = new Float32Array(MAX * 3), bits = Array.from({ length: MAX }, () => ({ v: new THREE.Vector3(), life: 0, g: 9 }));
  const bitGeo = new THREE.BufferGeometry(); bitGeo.setAttribute("position", new THREE.BufferAttribute(bitPos, 3)); bitGeo.setAttribute("color", new THREE.BufferAttribute(bitCol, 3));
  const bitObj = new THREE.Points(bitGeo, new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, depthWrite: false })); bitObj.frustumCulled = false; scene.add(bitObj);
  let nextBit = 0, liveBits = 0;
  function burst(x: number, y: number, z: number, n: number, colors: number[], power = 2, gravity = 9): void {
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const k = nextBit++ % MAX, a = rng.range(0, Math.PI * 2), v = rng.range(0.3, 1) * power;
      bitPos.set([x, y, z], k * 3); c.set(rng.pick(colors)); bitCol.set([c.r, c.g, c.b], k * 3);
      bits[k]!.v.set(Math.cos(a) * v, rng.range(0.2, 1.1) * power, Math.sin(a) * v); bits[k]!.life = rng.range(0.4, 0.95); bits[k]!.g = gravity;
    }
    liveBits = 1;
  }
  const puffG = new THREE.IcosahedronGeometry(0.16, 1);
  function dust(x: number, z: number, n = 6, color = 0xe8dcc0, y = 0.1): void {
    for (let i = 0; i < n; i++) {
      const m = prop(new THREE.Mesh(puffG, new THREE.MeshStandardMaterial({ color, roughness: 1, transparent: true }))), a = i / n * Math.PI * 2 + rng.range(0, 0.6), r = rng.range(0.25, 0.6);
      void tween(rng.range(0.4, 0.7), (k) => { m.position.set(x + Math.cos(a) * r * k, y + 0.35 * k, z + Math.sin(a) * r * k); m.scale.setScalar(0.5 + k * 1.2); m.material.opacity = 0.9 * (1 - k); }).then(() => { scene.remove(m); });
    }
  }
  const MAGIC = [0x7fd0ff, 0xff4a6a];
  async function bolt(from: Actor, to: THREE.Vector3, dur = 0.28): Promise<void> {
    const color = MAGIC[from.color]!, m = prop(new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }))), halo = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), flat(color, 0.55)); m.add(halo);
    const p = from.root.position, a = new THREE.Vector3(p.x + Math.sin(from.root.rotation.y) * 0.35, 0.72, p.z + Math.cos(from.root.rotation.y) * 0.35);
    sound("bolt"); spell.color.set(color);
    await tween(dur, (k) => { m.position.lerpVectors(a, to, k); spell.position.copy(m.position); spell.intensity = 5; if (rng.next() < 0.6) burst(m.position.x, m.position.y, m.position.z, 1, [color, 0xffffff], 0.5, 1); });
    scene.remove(m); spell.intensity = 0; sound("zap"); burst(to.x, to.y, to.z, 22, [color, 0xffffff], 2.4, 5); shake = 0.05;
  }

  // ---- moving about ----
  async function face(a: Actor, x: number, z: number, dur = 0.16): Promise<void> {
    const dx = x - a.root.position.x, dz = z - a.root.position.z;
    if (Math.hypot(dx, dz) < 0.01) return;
    await faceTo(a, Math.atan2(dx, dz), dur);
  }
  async function faceTo(a: Actor, to: number, dur = 0.16): Promise<void> {
    const from = a.root.rotation.y, d = turn(from, to);
    if (Math.abs(d) > 0.02) await tween(dur * (0.5 + Math.abs(d) / Math.PI), (k) => { a.root.rotation.y = from + d * smooth(k); });
  }
  async function go(a: Actor, x: number, z: number, pace = 0): Promise<void> {
    const fx = a.root.position.x, fz = a.root.position.z, d = Math.hypot(x - fx, z - fz);
    if (d < 0.02) return;
    a.acting = true; await face(a, x, z);
    const runs = d > 1.6 || pace > 0, v = pace || (a.horse ? 3.6 : a.rig === "l" ? 2.1 : runs ? 3 : 1.75);
    if (a.horse) a.gallop = 1; else a.play(runs ? "Running_A" : "Walking_A", { loop: true, rate: a.rig === "l" ? 1.25 : runs ? 1.25 : 1.35 });
    const every = a.rig === "l" ? 0.55 : 0.42; let stepAt = 0;
    await tween(d / v, (k) => {
      a.root.position.x = fx + (x - fx) * k; a.root.position.z = fz + (z - fz) * k;
      if (k * d >= stepAt) { stepAt += every; if (a.rig === "l") { sound("thud", 0.35); shake = Math.max(shake, 0.018); } else sound(a.horse ? "hoof" : "step"); }
    });
    a.gallop = 0; a.rest(0.15);
  }
  async function jump(a: Actor, x: number, z: number, high: number, dur: number): Promise<void> {
    a.acting = true; await face(a, x, z);
    const fx = a.root.position.x, fz = a.root.position.z;
    sound("whoosh"); if (!a.horse) a.play("Jump_Full_Short", { rate: 1.17 / dur });
    await tween(dur, (k) => { a.root.position.set(fx + (x - fx) * k, Math.sin(Math.PI * k) * high, fz + (z - fz) * k); a.body.rotation.x = a.horse ? -Math.cos(Math.PI * k) * 0.45 : 0; });
    a.root.position.y = 0; a.body.rotation.x = 0; sound("thud", 0.5); dust(x, z, 5); a.rest(0.15);
  }

  // ---- fights ----
  const chest = (a: Actor) => new THREE.Vector3(a.root.position.x, a.horse ? 0.85 : 0.6, a.root.position.z);
  function react(a: Actor, how: React, other: Actor): void {
    const p = a.root.position, o = other.root.position, dx = p.x - o.x, dz = p.z - o.z, n = Math.hypot(dx, dz) || 1, mx = (p.x + o.x) / 2, mz = (p.z + o.z) / 2;
    const nudge = (d: number, back: boolean) => { const x = p.x, z = p.z; void tween(back ? 0.36 : 0.16, (k) => { const e = back ? Math.sin(Math.PI * k) : k; p.x = x + dx / n * d * e; p.z = z + dz / n * d * e; }); };
    if (how === "block") { sound("clang"); a.play("Melee_Block_Hit", { fade: 0.05, rate: 1.3 }); burst(mx, 0.7, mz, 16, [0xffffff, 0xffe08a], 1.8); nudge(0.12, true); shake = Math.max(shake, 0.03); }
    else if (how === "shrug") { sound("bonk"); burst(mx, 0.6, mz, 8, [0xffffff, 0xcccccc], 1.3); const b = a.body; void tween(0.25, (k) => { b.rotation.z = Math.sin(k * Math.PI * 4) * 0.05 * (1 - k); }); }
    else if (how === "dodge") { sound("whoosh"); if (a.horse) void tween(0.4, (k) => { a.body.position.y = Math.sin(Math.PI * k) * 0.4; }); else a.play(a.rig === "l" ? "Dodge_Backwards" : "Dodge_Backward", { fade: 0.05 }); nudge(0.35, true); }
    else if (how === "duck") { sound("whoosh"); void tween(0.45, (k) => { const e = Math.sin(Math.PI * k); a.body.scale.set(1 + e * 0.18, 1 - e * 0.45, 1 + e * 0.18); }); }
    else if (how === "hit") { sound("bonk"); a.play("Hit_A", { fade: 0.04 }); burst(p.x, a.horse ? 0.9 : 0.75, p.z, 14, [0xffd23f, 0xffffff, 0xff9f43], 2); nudge(0.1, false); shake = Math.max(shake, 0.06); }
  }
  /** The two fighters, and the line between them. */
  interface Ring { a: Actor; v: Actor; dx: number; dz: number; gap: number }
  const other = (r: Ring, w: Who) => (w === "a" ? r.v : r.a), who = (r: Ring, w: Who) => (w === "a" ? r.a : r.v);
  async function beat(r: Ring, b: Beat): Promise<void> {
    if (b.do === "end") return ending(r, b.how);
    if (b.do === "clash") {
      const both = [r.a, r.v] as const, mid = chest(r.a).add(chest(r.v)).multiplyScalar(0.5);
      for (const x of both) x.play(x.has("Ranged_Magic_Shoot") ? "Ranged_Magic_Shoot" : "Melee_Block");
      await wait(0.38); await Promise.all(both.map((x) => bolt(x, mid, 0.18)));
      sound("boom", 0.5); burst(mid.x, mid.y, mid.z, 40, [MAGIC[0]!, MAGIC[1]!, 0xffffff], 3, 4); shake = 0.09; await wait(0.4);
      return;
    }
    const me = who(r, b.by), foe = other(r, b.by), rate = ("rate" in b && b.rate) || 1;
    if (b.do === "act") { const t = me.play(b.clip, { rate }); if (/Raise|Summon/.test(b.clip)) { sound("chime"); spell.color.set(MAGIC[me.color]!); spell.position.copy(chest(me)).setY(1.2); void tween(Math.min(t, 1), (k) => { spell.intensity = Math.sin(Math.PI * k) * 5; burst(me.root.position.x, 0.2, me.root.position.z, 1, [MAGIC[me.color]!, 0xffffff], 1.4, -1); }); } await wait(b.cut ? Math.min(t, b.cut / rate) : t); return; }
    if (b.do === "swing") {
      const t = me.play(b.clip, { rate, fade: 0.08 }), hit = Math.min(t, b.at / rate);
      if (b.vs === "block" && b.clip) void wait(Math.max(0, hit - 0.25)).then(() => foe.play("Melee_Block", { fade: 0.1 }));
      await wait(Math.max(0, hit - 0.12)); sound("whoosh", 0.8); await wait(0.12);
      react(foe, b.vs, me); if (b.vs !== "none") await wait(b.vs === "hit" ? 0.16 : Math.min(0.45, Math.max(0.1, t - hit))); // a finishing blow runs straight into its ending
      return;
    }
    if (b.do === "bolt") {
      const t = me.play(b.clip, { rate, fade: 0.08 }); await wait(Math.min(t, b.at / rate));
      if (b.vs === "block" || b.vs === "reflect") foe.play("Melee_Block", { fade: 0.05 });
      await bolt(me, chest(foe).add(new THREE.Vector3(b.vs === "dodge" || b.vs === "none" ? r.dx * (b.by === "v" ? -1 : 1) : 0, 0, b.vs === "dodge" || b.vs === "none" ? r.dz * (b.by === "v" ? -1 : 1) : 0)));
      if (b.vs === "reflect") { sound("clang"); await bolt(foe, chest(me), 0.22); react(me, "hit", foe); } else react(foe, b.vs, me);
      await wait(0.35);
      return;
    }
    const s = b.by === "a" ? 1 : -1, p = me.root.position, q = foe.root.position, side = 0.42; // charge or leap: end up on the far side, then turn round
    if (b.do === "leap") { await jump(me, q.x + r.dx * s * r.gap, q.z + r.dz * s * r.gap, 1.5, 0.6); }
    else {
      const back = 0.45, bx = p.x - r.dx * s * back, bz = p.z - r.dz * s * back, pass = async (x: Actor, sx: number, target: THREE.Vector3) => {
        const f = x.root.position.clone(), to = target.clone().add(new THREE.Vector3(r.dx * sx * over, 0, r.dz * sx * over));
        x.gallop = x.horse ? 1.3 : 0; if (!x.horse) x.play("Running_A", { loop: true, rate: 1.5 });
        await tween(0.62, (k) => { const e = Math.sin(Math.PI * k) * side * sx; x.root.position.set(f.x + (to.x - f.x) * k + r.dz * e, 0, f.z + (to.z - f.z) * k - r.dx * e); });
        x.gallop = 0;
      };
      if (b.both) { foe.gallop = foe.horse ? 1 : 0; void go(foe, q.x + r.dx * s * back, q.z + r.dz * s * back, 2.4); }
      const p0 = p.clone(), q0 = q.clone(); await go(me, bx, bz, 2.4); await face(me, q.x, q.z, 0.12); if (b.both) await face(foe, p.x, p.z, 0.12); sound("horn", 0.8); await wait(0.15);
      const there = b.both ? q0 : q.clone(), here = p0, over = b.both ? 0.25 : r.gap; // a joust: they swap ends
      const passes = [pass(me, s, there)]; if (b.both) passes.push(pass(foe, -s, here));
      if (me.horse) me.play("Melee_1H_Attack_Slice_Horizontal", { rate: 1.6 });
      for (let i = 0; i < 4; i++) { sound("hoof"); await wait(0.075); }
      if (b.both) { sound("clang"); const mid = here.add(there).multiplyScalar(0.5); burst(mid.x, 0.8, mid.z, 18, [0xffffff, 0xffe08a], 2); }
      react(foe, b.vs, me); await Promise.all(passes);
    }
    r.dx = foe.root.position.x - me.root.position.x; r.dz = foe.root.position.z - me.root.position.z; // the line has turned round
    const n = Math.hypot(r.dx, r.dz) || 1; r.dx = r.dx / n * s; r.dz = r.dz / n * s;
    await Promise.all([face(me, foe.root.position.x, foe.root.position.z), b.do === "charge" && b.vs === "hit" ? wait(0) : face(foe, me.root.position.x, me.root.position.z)]);
    me.rest();
  }

  /** How the loser leaves. Each one ends with them off the board. */
  async function ending(r: Ring, how: Ending): Promise<void> {
    const v = r.v, p = v.root.position, b = v.body, x = p.x, z = p.z, dx = r.dx, dz = r.dz;
    v.root.getObjectByName("base")!.visible = false; if (focus) focus.wide = 0.55;
    const gone = () => { v.root.visible = false; };
    const bolts = (horse: THREE.Object3D | null) => { // a horse with no rider runs for it
      if (!horse) return;
      const h = prop(new THREE.Group()); h.position.set(x, 0, z); h.rotation.y = v.root.rotation.y + Math.PI * 0.8; h.add(horse); horse.position.set(0, 0, 0);
      const a = h.rotation.y; void tween(1.5, (k) => { h.position.set(x + Math.sin(a) * k * 9, Math.abs(Math.sin(k * 26)) * 0.18 - (k > 0.5 ? (k - 0.5) * 3 : 0), z + Math.cos(a) * k * 9); h.rotation.x = Math.sin(k * 26) * 0.16; }).then(() => scene.remove(h));
    };
    const fly = async (hx: number, hz: number, dur = 1.2) => { sound("slide"); v.play("Death_A", { fade: 0.05, rate: 0.7 }); if (focus) focus.wide = 0.8; await tween(dur, (k) => { const e = 1 - (1 - k) ** 1.7; p.set(x + hx * 2.3 * e, 5.2 * k - 3.6 * k * k, z + hz * 2.3 * e); b.rotation.x = -k * 13; b.scale.setScalar(1 - k * k * 0.85); }); gone(); };
    switch (how) {
      case "fall": {
        bolts(v.dismount());
        const bones = v.color === BLACK && v.rig === "m"; sound(bones ? "bones" : "thud");
        const t = v.play(bones ? "Skeletons_Death" : "Death_A", { rate: bones ? 1.6 : 1 });
        await wait(Math.min(t, 1.1)); sound("thud", 0.6); dust(x, z); await wait(0.35); await tween(0.4, (k) => { p.y = -0.7 * k; }); gone(); break;
      }
      case "launch": sound("boom", 0.6); shake = 0.12; dust(x, z, 8); await fly(dx, dz); burst(x + dx * 2.3, 1.7, z + dz * 2.3, 24, [0xffffff, 0xffd23f], 1, 0); sound("chime", 0.6); await wait(0.15); break;
      case "throwoff": {
        const horse = v.dismount(); sound("bonk"); bolts(horse); v.play("Death_A", { fade: 0.05, rate: 0.9 });
        await tween(0.75, (k) => { p.set(x + dx * 1.1 * k, 0.4 * (1 - k) + Math.sin(Math.PI * k) * 1.5, z + dz * 1.1 * k); b.rotation.x = -k * Math.PI * 2; });
        b.rotation.x = 0; sound("thud"); shake = 0.08; dust(p.x, p.z, 9); if (v.color === BLACK) sound("bones", 0.7); await wait(0.4); sound("poof"); dust(p.x, p.z, 8, 0xffffff, 0.3); gone(); await wait(0.15); break;
      }
      case "flatten":
        sound("boom", 0.8); shake = 0.14; dust(x, z, 10); await tween(0.09, (k) => { b.scale.set(1 + k * 0.75, 1 - k * 0.93, 1 + k * 0.75); });
        await tween(0.6, (k) => { b.scale.y = 0.07 + Math.abs(Math.sin(k * 14)) * 0.05 * (1 - k); }); await tween(0.35, (k) => { b.scale.x = b.scale.z = 1.75 * (1 - k) + 0.001; }); sound("poof"); gone(); break;
      case "poof": sound("poof"); dust(x, z, 12, MAGIC[r.a.color], 0.5); burst(x, 0.7, z, 40, [MAGIC[r.a.color]!, 0xffffff], 2.4, 3); await tween(0.14, (k) => { b.scale.set(1 - k * 0.9, 1 + k * 0.7, 1 - k * 0.9); }); gone(); await wait(0.35); break;
      case "chess": { // turned into an ordinary chess piece, which wobbles and falls over
        sound("chime"); burst(x, 0.7, z, 44, [MAGIC[r.a.color]!, 0xffffff], 2.2, 3); dust(x, z, 10, 0xffffff, 0.4); gone();
        const toy = prop(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.3, 0], [0.32, 0.06], [0.28, 0.14], [0.13, 0.24], [0.1, 0.5], [0.2, 0.56], [0.1, 0.62], [0.18, 0.72], [0.2, 0.82], [0.15, 0.93], [0, 0.98]].map(([w, h]) => new THREE.Vector2(w, h)), 24), new THREE.MeshStandardMaterial({ color: v.color ? 0x2a2733 : 0xfff6e6, roughness: 0.35 }))); toy.castShadow = true; toy.position.set(x, 0, z); toy.rotation.order = "YXZ"; toy.rotation.y = Math.atan2(dx, dz);
        await wait(0.45); await tween(0.5, (k) => { toy.rotation.x = Math.sin(k * 15) * 0.16 * k; }); await tween(0.32, (k) => { toy.rotation.x = k * k * Math.PI / 2; toy.position.y = 0.14 * k; }); sound("bonk"); dust(x + dx * 0.4, z + dz * 0.4, 5); await wait(0.35); await tween(0.3, (k) => { toy.scale.setScalar(1 - k * 0.99); }); break;
      }
      case "timber": { // goes over like a tree
        bolts(v.dismount()); v.root.rotation.y = Math.atan2(-dx, -dz); v.play("Idle_A"); sound("slide", 0.7);
        await tween(0.35, (k) => { b.rotation.x = Math.sin(k * 12) * 0.05; }); await tween(0.62, (k) => { b.rotation.x = -k * k * k * Math.PI / 2; });
        sound("boom"); shake = 0.2; dust(x + dx * 0.5, z + dz * 0.5, 14); await wait(0.5); await tween(0.4, (k) => { p.y = -0.8 * k; }); gone(); break;
      }
      case "crumble": {
        sound("crumble"); const y = b.position.x; await tween(0.55, (k) => { b.position.x = y + Math.sin(k * 60) * 0.04; b.scale.y = 1 - k * 0.12; shake = 0.05; });
        const g = new THREE.BoxGeometry(0.24, 0.18, 0.2), m = mat(v.color ? 0x4a4048 : 0xa8adb5); gone(); dust(x, z, 14); shake = 0.14;
        await Promise.all(Array.from({ length: 16 }, (_, i) => { const o = prop(new THREE.Mesh(g, m)); o.castShadow = true; const a = i * 2.4, d = 0.25 + (i % 4) * 0.14, h = 0.2 + i * 0.075, s = rng.range(-6, 6); return tween(0.5 + h * 0.2, (k) => { o.position.set(x + Math.cos(a) * d * (0.4 + k), Math.max(0.09, h + Math.sin(k * 2.2) * 0.35 - h * k * k * 1.2), z + Math.sin(a) * d * (0.4 + k)); o.rotation.set(s * k, s * k * 0.7, 0); }).then(() => wait(0.3)).then(() => tween(0.3, (k) => { o.scale.setScalar(1 - k * 0.99); })); })); break;
      }
      case "freeze": {
        sound("ice"); const ice = prop(new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.3, 0.78), new THREE.MeshStandardMaterial({ color: 0xa8e4ff, transparent: true, opacity: 0.55, roughness: 0.08, emissive: 0x1a4a66 }))); ice.position.set(x, 0.65, z); v.mixer.timeScale = 0;
        await tween(0.16, (k) => { ice.scale.set(1, k + 0.01, 1); ice.position.y = 0.65 * k; }); await wait(0.6);
        for (const k of [0, 1]) { r.a.play(r.a.has("Melee_Unarmed_Attack_Kick") ? "Melee_Unarmed_Attack_Kick" : "Melee_Unarmed_Kick", { rate: 1.4 }); await wait(0.3); sound("ice"); ice.rotation.y += 0.06 * (k + 1); burst(x, 0.7, z, 10, [0xffffff, 0xa8e4ff], 1.6); await wait(0.25); }
        sound("ice"); sound("crumble", 0.4); shake = 0.1; scene.remove(ice); gone(); burst(x, 0.6, z, 90, [0xffffff, 0xa8e4ff, 0x5cc4f0], 3.2); await wait(0.55); break;
      }
      case "shrink": {
        sound("slide"); burst(x, 0.6, z, 24, [MAGIC[r.a.color]!, 0xffffff], 1.8, 3); await tween(0.6, (k) => { const s = 1 - 0.78 * k + Math.sin(k * 24) * 0.05 * (1 - k); b.scale.setScalar(s); });
        await wait(0.3); const a = Math.atan2(dx, dz) + 0.5; v.root.rotation.y = a; if (v.horse) v.gallop = 1.5; else v.play("Running_A", { loop: true, rate: 2.2 }); // and off it scampers
        await tween(1, (k) => { p.x = x + Math.sin(a) * 5 * k; p.z = z + Math.cos(a) * 5 * k; p.y = k > 0.8 ? -(k - 0.8) * 3 : 0; if (rng.next() < 0.2) sound("step", 0.7); }); v.gallop = 0; gone(); break;
      }
      case "ascend": {
        const m = flat(0xfff3b0, 0.4), beam = prop(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 6, 24, 1, true), m)); m.side = THREE.DoubleSide; beam.position.set(x, 3, z); sound("chime"); v.play("Waving", { loop: true });
        await tween(1.5, (k) => { p.y = k * k * 4.2; v.root.rotation.y += 0.03; m.opacity = 0.42 * Math.sin(Math.PI * Math.min(1, k * 1.05)); }); scene.remove(beam); gone(); sound("chime", 0.6); break;
      }
      case "bury":
        for (const d of [0.4, 0.8, 1.6]) { if (d > 0.4) { r.a.play("Melee_Unarmed_Punch", { rate: 1.8 }); await wait(0.34); } const y = p.y; sound("boom", 0.7); shake = 0.13; dust(x, z, 8, 0xb59a6a); await tween(0.08, (k) => { p.y = y + (-d - y) * k; }); await wait(0.28); } gone(); break;
      case "spin": sound("slide"); shake = 0.08; await tween(0.9, (k) => { b.rotation.y = k * k * 34; p.set(x + dx * 5.5 * k * k, Math.sin(Math.PI * k) * 0.5 + (k > 0.8 ? -(k - 0.8) * 6 : 0), z + dz * 5.5 * k * k); }); gone(); break;
    }
  }
  let focus: { x: number; z: number; side: number; on?: [Actor, Actor]; wide?: number; r?: number; up?: number } | null = null, zoom = 0;
  const WORD = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];
  /** The whole capture: walk up, fight, and the loser is gone. The winner is left where it fought. */
  async function fight(a: Actor, v: Actor, names: [string, string], grudge: boolean): Promise<void> {
    a.acting = v.acting = true;
    const f = FIGHTS[a.type]?.[v.type] ?? FIGHTS[PAWN]![PAWN]!, tx = v.root.position.x, tz = v.root.position.z;
    let dx = tx - a.root.position.x, dz = tz - a.root.position.z; const far = Math.hypot(dx, dz) || 1; dx /= far; dz /= far;
    const gap = a.rig === "l" || v.rig === "l" ? 1.12 : a.horse || v.horse ? 1.08 : 1;
    say(`${names[0]} takes ${names[1]}`);
    for (const o of at) if (o && o !== a && o !== v && Math.hypot(o.root.position.x - tx, o.root.position.z - tz) < 2.3) { o.acting = true; void face(o, tx, tz, 0.3); }
    if (a.horse && far > 1.2) await jump(a, tx - dx * gap, tz - dz * gap, 1.3, 0.62); else if (Math.abs(far - gap) > 0.08) { if (far > gap) await go(a, tx - dx * gap, tz - dz * gap); }
    if (api.speed === "full") focus = { x: tx - dx * gap / 2, z: tz - dz * gap / 2, side: Math.atan2(dx, dz) + Math.PI / 2, on: [a, v] };
    await Promise.all([face(a, tx, tz), face(v, a.root.position.x, a.root.position.z)]);
    const r: Ring = { a, v, dx, dz, gap };
    if (api.speed === "full") {
      await wait(0.25); if (!grudge) say(f.title);
      if (grudge) { say(`Grudge match! ${names[0]} against ${names[1]}`); sound("horn"); v.play(v.color === BLACK && v.rig === "m" ? "Skeletons_Taunt" : v.rig === "l" ? "Flexing" : "Cheering"); await wait(1.05); }
      const last = f.beats.length - 2;
      for (const [i, b] of f.beats.entries()) { if (i === last && b.do === "swing") slow = 0.8; await beat(r, b); slow = 1; }
    } else for (const b of quick(f)) await beat(r, b);
    for (const o of at) if (o && o.acting && o !== a && o !== v && o.color === a.color && !o.horse) o.play("Cheering", { rate: 1.3 });
    if (api.speed === "full") { a.play(a.rig === "l" ? "Flexing" : "Cheering", { rate: 1.4 }); sound("cheer"); await wait(0.8); }
  }

  // ---- the other scenes ----
  async function promote(a: Actor, s: number, piece: number): Promise<Actor> {
    const p = a.root.position; a.acting = true; say("A pawn no more"); sound("chime");
    if (api.speed === "full") focus = { x: p.x, z: p.z, side: forward(a.color) + 0.5 };
    const m = flat(0xffe9a0, 0.5), beam = prop(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 7, 24, 1, true), m)); m.side = THREE.DoubleSide; beam.position.set(p.x, 3.5, p.z); a.play("Cheering");
    await tween(api.speed === "full" ? 1.3 : 0.5, (k) => { a.root.rotation.y += 0.02 + k * k * 0.5; p.y = k * 0.6; m.opacity = 0.55 * k; burst(p.x, 0.2, p.z, 1, [0xffd23f, 0xffffff], 1.6, -2); });
    const q = spawn(piece, X(s), Z(s)); q.acting = true; q.root.position.y = 0.6; at[s] = q; remove(a);
    sound("boom", 0.5); sound("horn"); burst(X(s), 1, Z(s), 90, [0xffd23f, 0xffffff, MAGIC[q.color]!], 3, 5); shake = 0.08;
    for (const o of at) if (o && o !== q && !o.horse) { if (o.color === q.color) { o.acting = true; o.play("Cheering"); } }
    await tween(0.4, (k) => { q.root.position.y = 0.6 * (1 - k); q.root.rotation.y = angle + (1 - k) * 5; /* the new queen turns to the player first */ m.opacity = 0.55 * (1 - k); q.body.scale.setScalar(0.5 + 0.5 * k); }); scene.remove(beam);
    q.play(q.rig === "l" ? "Flexing" : "Cheering"); await wait(api.speed === "full" ? 1.1 : 0.3);
    return q;
  }
  async function mateScene(loser: number, by: number): Promise<void> {
    const ks = loser, k = at[ks], full = api.speed === "full";
    if (!k) return;
    k.acting = true; k.mood = ""; seated = true;
    const p = k.root.position, home = k.root.rotation.y;
    const near = at[by], ex = (near?.root.position.x ?? 99) - p.x, ez = (near?.root.position.z ?? 99) - p.z, foe = full && near !== k && Math.hypot(ex, ez) < 2.4 ? near : null;
    focus = foe ? { x: p.x + ex / 2, z: p.z + ez / 2, side: Math.atan2(ex, ez) + Math.PI / 2, on: [k, foe] } : { x: p.x, z: p.z, side: home + 0.35 }; // from the side when the two are close, so neither hides the other
    say("Checkmate"); sound("horn"); k.rest(); await wait(0.5);
    if (full) {
      say("Nowhere left to run");
      for (const d of [0.9, -0.9, 0]) { await faceTo(k, home + d, 0.35); await wait(0.22); } // nowhere left to run
      if (foe) { // one last swing, and somebody is ready for it
        say("The king's last stand"); await face(k, foe.root.position.x, foe.root.position.z, 0.3); foe.acting = true; await face(foe, p.x, p.z, 0.2);
        k.play("Melee_2H_Attack_Chop", { rate: 1.2 }); await wait(0.65); sound("clang"); burst(p.x + Math.sin(k.root.rotation.y) * 0.5, 0.8, p.z + Math.cos(k.root.rotation.y) * 0.5, 20, [0xffffff, 0xffe08a], 2); foe.play("Melee_Block", { fade: 0.05 }); shake = 0.05; await wait(0.7); foe.rest();
      }
      await faceTo(k, home, 0.25);
    }
    const hat = k.person.getObjectByName("crown"); // the crown comes off and rolls away
    if (hat) {
      const from = hat.getWorldPosition(new THREE.Vector3()), size = hat.getWorldScale(new THREE.Vector3()).x; hat.visible = false;
      const c = crown(k.color); c.scale.setScalar(size); c.position.copy(from); scene.add(c); fallen = c;
      k.play("Hit_A"); const a = home + 0.5, tx = p.x + Math.sin(a) * 0.62, tz = p.z + Math.cos(a) * 0.62;
      await tween(0.5, (t) => { c.position.set(from.x + (tx - from.x) * t, from.y + Math.sin(t * Math.PI) * 0.3 + (0.16 - from.y) * t * t, from.z + (tz - from.z) * t); c.rotation.set(t * 5, 0, t * 3); });
      sound("clang", 0.6); await tween(0.6, (t) => { c.rotation.set(5 * (1 - t) + Math.sin(t * 20) * 0.2 * (1 - t), t * 7, 3 * (1 - t)); c.position.y = 0.16 - 0.1 * t; }); sound("clang", 0.25);
    }
    k.play("Sit_Floor_Down", { rate: 1.2 }); await wait(0.8); k.play("Sit_Floor_Idle", { loop: true });
    say(k.color ? "The Living Crown wins" : "The Bone Court wins"); sound("cheer"); sound("horn", 0.8);
    focus = null; orbit = 0.0001;
    for (const o of at) if (o && o !== k) { o.acting = true; if (o.color !== k.color) o.play(o.rig === "l" ? "Flexing" : "Cheering", { loop: true, rate: rng.range(0.85, 1.25) }); else if (o.rig === "m" && !o.horse) void wait(rng.range(0, 0.7)).then(() => { o.play("Sit_Floor_Down"); return wait(0.95); }).then(() => o.play("Sit_Floor_Idle", { loop: true })); }
    for (let i = 0; i < (full ? 5 : 2); i++) { burst(rng.range(-3, 3), 2.2, rng.range(-3, 3), 46, [0xffd23f, 0xff7b54, 0x7fd0ff, 0xffffff, 0x4de3a0], 2.6, 4); await wait(0.55); }
  }
  let fallen: THREE.Object3D | null = null;
  function standUp(): void { // a new game, or a move taken back, after the king sat down
    if (fallen) { scene.remove(fallen); fallen = null; }
    orbit = 0;
    if (seated) { seated = false; rebuild(); }
  }
  async function drawScene(): Promise<void> {
    seated = true; say("A draw. Everybody sit down"); focus = null;
    for (const o of at) if (o) { o.acting = true; o.mood = ""; if (o.type === KING) { o.rest(); void wait(0.2).then(() => o.play("Waving", { loop: true })); } else if (o.rig === "m" && !o.horse) { o.play("Sit_Floor_Down"); void wait(0.95).then(() => o.play("Sit_Floor_Idle", { loop: true })); } }
    await wait(1.8);
  }
  async function playMove(m: Move, prevHeroes: (Hero | null)[]): Promise<void> {
    const us = colorOf(m.piece), a = at[m.from]!, capSq = m.flag === 1 ? m.to + (us === WHITE ? 8 : -8) : m.to, v = m.cap ? at[capSq] : null;
    const title = (s: number, p: number) => prevHeroes[s]?.name || `${us === colorOf(p) ? "The" : "a"} ${WORD[typeOf(p)]}`;
    a.mood = "";
    at[m.from] = null;
    if (v) { at[capSq] = null; extras.push(v); }
    at[m.to] = a;
    if (v) { await fight(a, v, [title(m.from, m.piece), title(capSq, m.cap)], (prevHeroes[capSq]?.wins ?? 0) >= 2); a.gallop = 0; }
    if (m.flag === 2 || m.flag === 3) {
      const rf = m.flag === 2 ? m.to + 1 : m.to - 2, rt = m.flag === 2 ? m.to - 1 : m.to + 1, rook = at[rf]; say("The king takes cover");
      if (rook) { at[rf] = null; at[rt] = rook; const away = us === WHITE ? -0.55 : 0.55; await Promise.all([go(a, X(m.to), Z(m.to), 2.2), (async () => { const z = Z(rf); await go(rook, X(rf), z + away); await go(rook, X(rt), z + away, 2.6); await go(rook, X(rt), z); })()]); await faceTo(rook, forward(us)); }
    } else if (a.horse && !v) await jump(a, X(m.to), Z(m.to), 1.3, 0.7);
    else await go(a, X(m.to), Z(m.to));
    await faceTo(a, stance(us, a.type));
    if (m.promo) await promote(a, m.to, m.promo | (us << 3));
  }

  // ---- camera ----
  let angle = 0, angleTo = 0, dist = 10, orbit = 0;
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), fEye = new THREE.Vector3(), fLook = new THREE.Vector3();
  const home = (a: number, d: number) => { const f = camera.aspect < 1 ? 0.45 : 0.8; eye.set(Math.sin(a) * d * f, d * (camera.aspect < 1 ? 1.25 : 1.2), Math.cos(a) * d * f); look.set(0, 0.2, 0); };
  function aim(): void {
    home(angle + orbit, dist * (1 + 0.42 * Math.abs(Math.sin(2 * orbit)))); // corner on, the board is wider
    seat.position.copy(eye); seat.lookAt(look); seat.updateMatrixWorld();
    if (zoom > 0) { const k = smooth(zoom); eye.lerp(fEye, k); look.lerp(fLook, k); }
    if (shake > 0.001) eye.add(new THREE.Vector3(rng.range(-shake, shake), rng.range(-shake, shake), 0));
    camera.position.copy(eye); camera.lookAt(look); camera.updateMatrixWorld();
  }
  function fit(): void {
    const v = new THREE.Vector3();
    for (dist = 6; dist < 40; dist += 0.25) {
      home(0, dist); camera.position.copy(eye); camera.lookAt(look); camera.updateMatrixWorld();
      if (([[-4.55, 0, 4.55], [4.55, 0, 4.55], [-4.55, 0, -4.55], [4.55, 0, -4.55], [-3.5, 1.6, -3.5], [3.5, 1.6, -3.5], [-3.9, 1.2, 3.5], [3.9, 1.2, 3.5]] as const).every(([x, y, z]) => { v.set(x, y, z).project(camera); return Math.abs(v.x) <= 0.99 && Math.abs(v.y) <= 0.98; })) break;
    }
  }
  /** Hide whoever is standing between the camera and the fight. */
  function clearView(): void {
    for (const a of at) {
      if (!a) continue;
      if (zoom < 0.35 || !focus) { a.root.visible = true; continue; }
      const p = a.root.position, dx = fEye.x - focus.x, dz = fEye.z - focus.z, n = Math.hypot(dx, dz), along = ((p.x - focus.x) * dx + (p.z - focus.z) * dz) / n, off = Math.abs((p.x - focus.x) * dz - (p.z - focus.z) * dx) / n;
      const fighting = !!focus.on?.includes(a) || Math.hypot(p.x - focus.x, p.z - focus.z) < 0.4;
      a.root.visible = fighting || ((along < 0.35 || off > 1.35) && !focus.on?.some((f) => Math.hypot(p.x - f.root.position.x, p.z - f.root.position.z) < 0.62)); // nor may anyone be trampled
    }
  }

  // ---- idle: every couple of seconds somebody gets bored ----
  let boredom = 2;
  const FIDGET: Record<number, string[]> = { [PAWN]: ["Push_Ups", "Waving", "Idle_B", "Interact"], [KNIGHT]: ["rear", "Waving"], [BISHOP]: ["Idle_B", "Ranged_Magic_Raise", "Interact"], [ROOK]: ["Flexing", "Idle_B"], [QUEEN]: ["Idle_B", "Ranged_Magic_Raise", "Waving"], [KING]: ["Idle_B", "Interact", "Waving"] };
  let fidgeting: { a: Actor; t: number } | null = null;
  function fidget(dt: number): void {
    if (fidgeting) { fidgeting.t -= dt; if (fidgeting.t <= 0) { if (!fidgeting.a.acting) fidgeting.a.rest(); fidgeting = null; } return; }
    boredom -= dt;
    if (boredom > 0 || staging || seated) return;
    boredom = rng.range(1.5, 3.5);
    const free = at.filter((a): a is Actor => !!a && !a.acting && !a.mood);
    if (!free.length) return;
    const a = rng.pick(free), what = rng.pick(FIDGET[a.type]!);
    if (what === "rear") { const b = a.body; void tween(0.9, (k) => { const e = Math.sin(Math.PI * k); b.rotation.x = -e * 0.5; b.position.y = e * 0.12; }); } else fidgeting = { a, t: a.play(what, { fade: 0.25 }) };
  }

  const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  /** The spot on the ground under this point of the picture. */
  const under = (x: number, y: number) => { ray.setFromCamera(new THREE.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera); return ray.ray.intersectPlane(floor, new THREE.Vector3()); };
  let quality = 0, slowness = 0.016, since = 0, lastRaf = performance.now();
  renderer.shadowMap.autoUpdate = false;
  let raf = 0, lastT = performance.now(), dead = false, byHand = false, tick = 0, dirty = true;
  const api: BattleStage = {
    speed: calm.matches ? "off" : "full",
    onCamera: () => {}, onCaption: () => {}, onLost: () => {},
    get turning() { return angle !== angleTo; },
    get caption() { return caption; },
    get busy() { return staging; },
    show(pos, mk, move, sc) {
      const same = pos === current && !move;
      if (!same) {
        if (staging) { waits = []; tweens = []; run++; finish(); }
        const prev = current, was = over; current = pos; over = sc?.over ?? "";
        story = sc?.heroes ?? Array(64).fill(null);
        if (seated || was) standUp();
        if (move && prev && at[move.from] && api.speed !== "off") perform(async () => {
          await playMove(move, sc?.before ?? []);
          settle();
          if (over === "checkmate") await mateScene(kingSq(pos, pos.turn), move.to); else if (over) await drawScene();
        });
        else if (move && prev && at[move.from]) { rebuild(); if (move.cap) { sound("poof"); burst(X(move.to), 0.6, Z(move.to), 24, [0xffffff, 0xffd23f], 2); } else sound("step"); }
        else rebuild();
      }
      for (let s = 0; s < 64; s++) {
        const m = marks[s]!, isLast = !!mk.last && (s === mk.last.from || s === mk.last.to), isHint = !!mk.hint && (s === mk.hint.from || s === mk.hint.to), t = mk.targets.includes(s);
        m.visible = !offstage && (s === mk.sel || (s === mk.check && !staging) || isLast || isHint);
        m.material = s === mk.sel ? M.sel : s === mk.check ? M.check : isHint ? M.hint : M.last;
        dots[s]!.visible = t && !offstage && !pos.b[s]; rings[s]!.visible = t && !offstage && !!pos.b[s];
      }
      dirty = true;
    },
    whenIdle(fn) { if (staging) idlers.push(fn); else fn(); },
    skip() { if (staging) finish(); },
    replay(av, vv) {
      if (staging) finish();
      perform(async () => {
        for (const a of at) if (a) a.root.visible = false;
        offstage = at; at = Array(64).fill(null);
        const a = spawn(av, -1.6, 0), v = spawn(vv, 1, 0); extras.push(a, v);
        await wait(0.3); await fight(a, v, [`The ${WORD[typeOf(av)]}`, `a ${WORD[typeOf(vv)]}`], false);
      });
    },
    side(color, instant) {
      angleTo = color === WHITE ? 0 : Math.PI; forWhite.visible = color === WHITE; forBlack.visible = color !== WHITE;
      if (instant || calm.matches) angle = angleTo;
      orbit = 0; aim(); api.onCamera(); dirty = true;
    },
    project(sq, piece): Box {
      const w = canvas.clientWidth, h = canvas.clientHeight, v = new THREE.Vector3(), k = 0.46;
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      const add = (x: number, y: number, z: number) => { v.set(x, y, z).project(seat); const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h; l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py); };
      for (const [dx, dz] of [[-k, -k], [k, -k], [-k, k], [k, k]] as const) add(X(sq) + dx, 0, Z(sq) + dz);
      if (piece) add(X(sq), HEIGHT3[typeOf(piece)]! * 0.4, Z(sq));
      v.set(X(sq), 0, Z(sq)).applyMatrix4(seat.matrixWorldInverse);
      return { left: l, top: t, width: r - l, height: b - t, z: Math.round(1000 + v.z * 10) };
    },
    pick(x, y) {
      ray.setFromCamera(new THREE.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera);
      const hit = ray.intersectObjects(at.flatMap((a) => (a ? [a.root.getObjectByName("proxy")!] : [])), false)[0];
      return hit ? at.indexOf(hit.object.userData.actor as Actor) : -1;
    },
    ground(x, y) {
      const p = under(x, y);
      return !p || Math.abs(p.x) >= 4 || Math.abs(p.z) >= 4 ? -1 : Math.floor(p.z + 4) * 8 + Math.floor(p.x + 4);
    },
    carry(sq, x, y) {
      dirty = true;
      if (sq < 0) { for (let s = 0; s < 64; s++) if (at[s] && at[s]!.root.position.y) { at[s]!.root.position.y = 0; if (!x) at[s]!.root.position.set(X(s), 0, Z(s)); } return; } // x: it was put down on a good square, so it walks on from there
      const p = under(x, y), lim = (v: number) => Math.max(-4.4, Math.min(4.4, v));
      if (p) at[sq]?.root.position.set(lim(p.x), 0.25, lim(p.z));
    },
    resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min([small ? 1.5 : 2, 1.25, 1, 0.75][quality]!, devicePixelRatio || 1)); renderer.setSize(w, h, false);
      camera.aspect = seat.aspect = w / h; camera.updateProjectionMatrix(); seat.updateProjectionMatrix(); fit(); aim(); api.onCamera(); dirty = true;
    },
    step(dt, draw) { byHand = true; lastT += dt * 1000; advance(lastT, dt, draw); },
    dispose() { dead = true; cancelAnimationFrame(raf); renderer.dispose(); },
  };

  function frame(now: number): void {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    if (byHand) return;
    const gap = (now - lastRaf) / 1000; lastRaf = now;
    if (gap < 1 && canvas.clientWidth) { slowness += (gap - slowness) * 0.08; if (slowness > 0.045 && quality < 3 && (since += slowness > 0.15 ? 9 : 1) > 25) { quality++; since = 0; slowness = 0.02; api.resize(); } } // a struggling machine gets a plainer picture instead of a jerky one
    const real = Math.min(0.25, (now - lastT) / 1000);
    if (canvas.clientWidth === 0) { lastT = now; return; } // hidden: another mode is showing
    if (!staging && !tweens.length && !dirty && angle === angleTo && !orbit && zoom === 0 && real < (calm.matches ? 0.25 : [0.03, 0.04, 0.07, 0.25][quality]!)) return; // at rest, 30 pictures a second is plenty
    lastT = now; advance(now, real, true);
  }
  function advance(now: number, real: number, draw: boolean): void {
    tick++; dirty = false;
    const dt = real * (api.speed === "quick" && staging ? 1.8 : 1) * slow;
    if (waits.length) { const due: (() => void)[] = []; waits = waits.filter((w) => (w.t -= dt) > 0 || (due.push(w.done), false)); for (const d of due) d(); }
    if (tweens.length) { const mine = tweens, r = run; tweens = []; const keep: typeof mine = []; for (const t of mine) { if (r !== run) break; t.t += dt; t.step(Math.min(1, t.t / t.dur)); if (t.t >= t.dur) t.done(); else keep.push(t); } if (r === run) tweens = keep.concat(tweens); }
    if (!calm.matches) fidget(dt);
    const all = extras.length ? [...at, ...extras] : at;
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      if (!a || !a.root.visible) continue;
      if (calm.matches && !staging && !seated) continue; // asked for less motion: nobody fidgets, but a fight they asked to see is still acted
      if (a.acting) a.mixer.update(dt); else if ((i + tick) % 2 === 0) a.mixer.update(dt * 2); // bystanders move at half the rate
      if (a.gallop) { const t = now / 1000 * 13; a.body.position.y = Math.abs(Math.sin(t)) * 0.13 * a.gallop; a.body.rotation.x = Math.sin(t) * 0.13; } else if (a.horse && a.acting && a.body.position.y && !tweens.length) { a.body.position.y = 0; a.body.rotation.x = 0; }
      if (a.mood === "nervous" && !a.acting) a.body.position.x = Math.sin(now / 28 + i) * 0.012;
      if (a.mood === "panic" && !a.acting) a.root.rotation.y = forward(a.color) + Math.sin(now / 190) * 0.9;
    }
    if (liveBits) {
      liveBits = 0;
      for (let i = 0; i < MAX; i++) { const b = bits[i]!; if (b.life <= 0) continue; b.life -= dt; if (b.life <= 0) { bitPos[i * 3 + 1] = -99; continue; } liveBits++; b.v.y -= b.g * dt; bitPos[i * 3]! += b.v.x * dt; bitPos[i * 3 + 1]! += b.v.y * dt; bitPos[i * 3 + 2]! += b.v.z * dt; }
      bitGeo.attributes.position!.needsUpdate = true; bitGeo.attributes.color!.needsUpdate = true;
    }
    let cam = shake > 0 || zoom > 0;
    if (focus?.on) { // keep both fighters in the picture, stepping back as they part; a loser who flies off is watched until gone
      const [a, v] = focus.on, p = a.root.position, q = v.root.position, d = v.root.visible ? Math.hypot(q.x - p.x, q.z - p.z) : 0, w = d ? Math.min(d, 3.6) / d * (focus.wide === 0.55 ? 0.6 : 0.5) : 0, k = 1 - Math.pow(focus.wide ? 0.0001 : 0.004, real);
      focus.x += (p.x + (q.x - p.x) * w - focus.x) * k; focus.z += (p.z + (q.z - p.z) * w - focus.z) * k;
      focus.r = (focus.r ?? 0) + (Math.max(0, Math.min(d, 3.6) - 1.2) * 0.95 + (focus.wide ?? 0) - (focus.r ?? 0)) * k; focus.up = (focus.up ?? 0) + ((v.root.visible ? Math.max(0, Math.min(2, q.y)) * 0.4 : 0) - (focus.up ?? 0)) * k;
    }
    if (focus) { // beside the fight, on whichever side is nearer the player's own seat
      const s = Math.cos(focus.side - angle) >= 0 ? focus.side : focus.side + Math.PI, r = 3.6 + (focus.r ?? 0);
      fLook.set(focus.x, 0.5 + (focus.up ?? 0), focus.z); fEye.set(focus.x + Math.sin(s) * r, r * 0.64, focus.z + Math.cos(s) * r);
    }
    const z0 = zoom; zoom = Math.max(0, Math.min(1, zoom + (focus && !calm.matches ? 1 : -1) * real / 0.55)); if (z0 !== zoom) cam = true;
    if (zoom > 0) clearView(); else if (z0 > 0) clearView();
    if (angle !== angleTo) { const step = real * Math.PI / 0.9; angle = Math.abs(angleTo - angle) <= step ? angleTo : angle + Math.sign(angleTo - angle) * step; cam = true; }
    if (calm.matches) { shake = 0; orbit = 0; }
    if (orbit) { orbit += real * 0.5; if (orbit >= Math.PI * 2) orbit = 0; cam = true; }
    if (cam) { aim(); shake = shake > 0.003 ? shake * Math.pow(0.0008, real) : 0; if (zoom === 0 && !shake) api.onCamera(); }
    if (draw) { if (tick % (quality + 1) === 0 || byHand) renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); }
  }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (staging) finish(); api.onLost(true); }); // the phone took the graphics away: end the show, play on flat
  canvas.addEventListener("webglcontextrestored", () => { renderer.shadowMap.needsUpdate = true; dirty = true; api.onLost(false); });
  aim(); raf = requestAnimationFrame(frame);
  return api;
}
