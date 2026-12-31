// The Modern board: a real 3D set in three.js. Pieces are turned on a lathe in code, so there are no model files.
// It only draws. Rules stay in chess.ts, and clicks still land on the page's 64 square buttons, which main.ts
// lays over the picture using project().
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Rng } from "./kit/rng.ts";
import { WHITE, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, colorOf, typeOf, type Pos, type Move } from "./chess.ts";

export interface Marks { sel: number; targets: number[]; last: Move | null; check: number; hint: Move | null }
export interface Box { left: number; top: number; width: number; height: number; z: number }
export interface Board3D {
  /** Show this position. With `move`, the piece travels there first. */
  show(pos: Pos, marks: Marks, move?: Move | null): void;
  /** Which side the camera sits behind. */
  side(color: number, instant?: boolean): void;
  /** Where a square's button goes, in CSS pixels inside the canvas. */
  project(sq: number, piece: number): Box;
  /** The square of the piece drawn under this point of the canvas (CSS pixels), or -1. */
  pick(x: number, y: number): number;
  /** The square of the board under this point, whatever stands in front of it, or -1. */
  ground(x: number, y: number): number;
  /** Hold this square's piece over a point while it is dragged; -1 puts everything back (Battle: with x = 1, a piece dropped on a good square walks on from there). */
  carry(sq: number, x: number, y: number): void;
  /** Slow circle round a square: the end of the game. */
  celebrate(sq: number): void;
  resize(): void;
  /** Called whenever the camera moved, so the buttons can follow. */
  onCamera: () => void;
  /** The graphics context went away (true) or came back (false). */
  onLost: (lost: boolean) => void;
  readonly busy: boolean;
  /** The camera is swinging round to the other player. */
  readonly turning: boolean;
  dispose(): void;
}

const fxRng = new Rng(7);
const X = (s: number) => (s & 7) - 3.5, Z = (s: number) => (s >> 3) - 3.5;

// ---- piece shapes: [radius, height] pairs spun round the middle ----
const FOOT: [number, number][] = [[0, 0], [0.34, 0], [0.36, 0.05], [0.34, 0.12], [0.26, 0.18]];
const PROFILE: Record<number, [number, number][]> = {
  [PAWN]: [...FOOT, [0.13, 0.42], [0.2, 0.48], [0.12, 0.54], [0.17, 0.6], [0.2, 0.7], [0.17, 0.8], [0.09, 0.87], [0, 0.89]],
  [ROOK]: [...FOOT, [0.2, 0.3], [0.19, 0.7], [0.28, 0.76], [0.28, 1.0], [0.2, 1.0], [0.2, 0.9], [0, 0.9]],
  [BISHOP]: [...FOOT, [0.14, 0.55], [0.23, 0.61], [0.24, 0.64], [0.13, 0.7], [0.19, 0.82], [0.21, 0.92], [0.19, 1.02], [0.11, 1.15], [0.05, 1.21], [0.085, 1.26], [0.06, 1.32], [0, 1.34]],
  [QUEEN]: [...FOOT, [0.14, 0.75], [0.23, 0.82], [0.13, 0.88], [0.19, 1.15], [0.26, 1.32], [0.18, 1.3], [0.1, 1.36], [0.09, 1.42], [0.05, 1.46], [0, 1.47]],
  [KING]: [...FOOT, [0.15, 0.8], [0.25, 0.88], [0.14, 0.94], [0.2, 1.2], [0.27, 1.3], [0.25, 1.34], [0.16, 1.41], [0, 1.44]],
  [KNIGHT]: [...FOOT, [0.25, 0.22], [0.27, 0.26], [0.23, 0.31], [0, 0.33]],
};
export const HEIGHT = [0, 0.89, 1.25, 1.34, 1.12, 1.47, 1.82];

/** A smooth tube through the stations [x, y, half-depth, half-width]: how the horse gets a neck and a head without a model file. */
function loft(stations: [number, number, number, number][], rows = 22, sides = 20): THREE.BufferGeometry {
  const path = new THREE.CatmullRomCurve3(stations.map(([x, y]) => new THREE.Vector3(x, y, 0))), size = new THREE.CatmullRomCurve3(stations.map(([, , a, b]) => new THREE.Vector3(a, b, 0)));
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const u = i / rows, c = path.getPoint(u), t = path.getTangent(u), k = size.getPoint(u);
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2, d = Math.cos(a) * k.x;
      pos.push(c.x - t.y * d, c.y + t.x * d, Math.sin(a) * k.y);
      if (i < rows && j < sides) { const n = i * (sides + 1) + j, m = n + sides + 1; idx.push(n, n + 1, m, n + 1, m + 1, m); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Each piece as two shapes: its body, and its trim (gold crown and cross, or dark eyes and the bishop's slit). */
function geometry(type: number): { body: THREE.BufferGeometry; trim?: THREE.BufferGeometry } {
  const join = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => g.toNonIndexed()));
  const lathe = new THREE.LatheGeometry(PROFILE[type]!.map(([r, h]) => new THREE.Vector2(r, h)), 32);
  if (type === KING) // a gold band and a cross big enough to read from above and from a phone
    return { body: lathe, trim: join([new THREE.BoxGeometry(0.1, 0.42, 0.1).translate(0, 1.61, 0), new THREE.BoxGeometry(0.34, 0.1, 0.1).translate(0, 1.66, 0), new THREE.TorusGeometry(0.265, 0.03, 8, 28).rotateX(Math.PI / 2).translate(0, 1.31, 0)]) };
  if (type === QUEEN) { // a ring of gold beads and one on top
    const beads: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.075, 14, 10).translate(0, 1.44, 0)];
    for (let i = 0; i < 8; i++) beads.push(new THREE.SphereGeometry(0.06, 10, 8).translate(Math.cos(i * Math.PI / 4) * 0.25, 1.36, Math.sin(i * Math.PI / 4) * 0.25));
    return { body: lathe, trim: join(beads) };
  }
  if (type === ROOK) { // battlements
    const teeth: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) teeth.push(new THREE.BoxGeometry(0.15, 0.14, 0.1).translate(0, 1.05, 0.23).rotateY(i * Math.PI / 3));
    return { body: join([lathe, ...teeth]) };
  }
  if (type === BISHOP) // the cut in the mitre
    return { body: lathe, trim: new THREE.BoxGeometry(0.045, 0.25, 0.27).rotateZ(-0.6).translate(0.115, 1.01, 0) };
  if (type === KNIGHT) { // nose toward -x
    const neck = loft([[0.03, 0.2, 0.2, 0.19], [0.07, 0.4, 0.21, 0.17], [0.11, 0.62, 0.19, 0.15], [0.08, 0.84, 0.17, 0.135], [0, 1.0, 0.14, 0.115], [-0.07, 1.09, 0.02, 0.02]]);
    const head = loft([[0.09, 1.06, 0.02, 0.02], [0.03, 1.02, 0.12, 0.1], [-0.09, 0.96, 0.155, 0.125], [-0.22, 0.86, 0.125, 0.105], [-0.34, 0.75, 0.09, 0.08], [-0.42, 0.67, 0.09, 0.085], [-0.47, 0.62, 0.02, 0.02]]);
    const extra: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [];
    for (const z of [-1, 1]) {
      extra.push(new THREE.ConeGeometry(0.055, 0.2, 10).rotateX(z * 0.22).translate(0, 1.18, z * 0.075));
      trim.push(new THREE.SphereGeometry(0.032, 10, 8).translate(-0.17, 0.96, z * 0.108), new THREE.SphereGeometry(0.02, 8, 6).translate(-0.425, 0.7, z * 0.075));
    }
    const mane: [number, number, number][] = [[0.09, 1.13, 0.5], [0.18, 1.02, 0.9], [0.245, 0.89, 1.2], [0.285, 0.75, 1.45], [0.295, 0.6, 1.6], [0.28, 0.45, 1.75]];
    for (const [x, y, a] of mane) extra.push(new THREE.SphereGeometry(0.1, 12, 8).scale(1.05, 0.6, 0.5).rotateZ(-a).translate(x, y, 0));
    return { body: join([lathe, neck, head, ...extra]), trim: join(trim) };
  }
  return { body: lathe };
}

export function createBoard3D(canvas: HTMLCanvasElement): Board3D {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);

  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x30264a, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-5, 11, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const glow = new THREE.PointLight(0x8a6cff, 30, 14);
  glow.position.set(5, 3, -6);
  scene.add(glow);

  // ---- the board ----
  const mat = (color: number, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(9, 0.5, 9), mat(0x2a1f3d, 0.5));
  rim.position.y = -0.26; rim.receiveShadow = true; rim.castShadow = true;
  scene.add(rim);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.35 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -0.5; table.receiveShadow = true;
  scene.add(table);
  const tile = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const light = mat(0xf0e6d2, 0.45), dark = mat(0x5b7a99, 0.45);
  for (let s = 0; s < 64; s++) {
    const m = new THREE.Mesh(tile, ((s >> 3) + (s & 7)) & 1 ? dark : light);
    m.position.set(X(s), 0, Z(s)); m.receiveShadow = true;
    scene.add(m);
  }
  // a-h and 1-8 on the rim, written once for each side of the table
  const forWhite = new THREE.Group(), forBlack = new THREE.Group(); // only the set facing the player shows
  forBlack.visible = false; scene.add(forWhite, forBlack);
  const label = (text: string, x: number, z: number, turned: boolean) => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d")!; g.fillStyle = "#cfc6e6"; g.font = "600 40px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 32, 34);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.position.set(x, 0.002, z); if (turned) m.rotation.y = Math.PI;
    (turned ? forBlack : forWhite).add(m);
  };
  for (let i = 0; i < 8; i++) {
    label("abcdefgh"[i]!, i - 3.5, 4.26, false); label("abcdefgh"[i]!, i - 3.5, -4.26, true);
    label(String(8 - i), -4.26, i - 3.5, false); label(String(8 - i), 4.26, i - 3.5, true);
  }
  // marks: one flat tile per square, coloured when needed
  const flat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const M = { last: flat(0xffd23f, 0.38), sel: flat(0xffd23f, 0.75), check: flat(0xff3b3b, 0.8), hint: flat(0x4de3a0, 0.7), dot: flat(0x111122, 0.45) };
  const marks: THREE.Mesh[] = [], dots: THREE.Mesh[] = [], rings: THREE.Mesh[] = [];
  const dotG = new THREE.CircleGeometry(0.17, 24).rotateX(-Math.PI / 2), ringG = new THREE.RingGeometry(0.36, 0.46, 32).rotateX(-Math.PI / 2);
  for (let s = 0; s < 64; s++) {
    const a = new THREE.Mesh(tile, M.last); a.position.set(X(s), 0.004, Z(s)); a.visible = false; scene.add(a); marks.push(a);
    const d = new THREE.Mesh(dotG, M.dot); d.position.set(X(s), 0.008, Z(s)); d.visible = false; scene.add(d); dots.push(d);
    const r = new THREE.Mesh(ringG, M.dot); r.position.set(X(s), 0.008, Z(s)); r.visible = false; scene.add(r); rings.push(r);
  }

  // ---- pieces ----
  const ivory = mat(0xfff6e6, 0.35, 0.05), ebony = mat(0x3b3550, 0.34, 0.1);
  const gold = mat(0xe0a526, 0.3, 0.45), ink = mat(0x1c1826, 0.4), pale = mat(0xd8cdf0, 0.4); // trim: gold for the royals, else the opposite shade
  const GEO = [null, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING].map((t) => (t ? geometry(t) : null));
  function build(p: number): THREE.Group {
    const g = new THREE.Group();
    const t = typeOf(p), { body, trim } = GEO[t]!;
    const add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; g.add(o); };
    add(body, colorOf(p) ? ebony : ivory);
    if (trim) add(trim, t >= QUEEN ? gold : colorOf(p) ? pale : ink);
    if (t === KNIGHT) g.rotation.y = colorOf(p) === WHITE ? 0.15 : Math.PI + 0.15; // side-on from both chairs: a horse is its profile
    if (t === BISHOP) g.rotation.y = -0.6;
    g.scale.setScalar(0.88);
    g.userData.piece = p;
    return g;
  }
  let at: (THREE.Group | null)[] = Array(64).fill(null);
  let current: Pos | null = null, sel = -1;
  function rebuild(): void {
    for (const o of at) if (o) scene.remove(o);
    at = Array(64).fill(null);
    if (!current) return;
    for (let s = 0; s < 64; s++) {
      const p = current.b[s]!;
      if (!p) continue;
      const o = build(p); o.position.set(X(s), 0, Z(s)); scene.add(o); at[s] = o;
    }
  }

  // ---- motion ----
  type Slide = { o: THREE.Group; fx: number; fz: number; tx: number; tz: number; t: number; dur: number; hop: number };
  type Fall = { o: THREE.Group; t: number };
  let slides: Slide[] = [], falls: Fall[] = [], pendingRebuild = false;
  const N = 90, sparkPos = new Float32Array(N * 3), sparkVel = new Float32Array(N * 3);
  let sparkLife = 0;
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffd23f, size: 0.1, transparent: true, depthWrite: false }));
  sparks.visible = false; sparks.frustumCulled = false; scene.add(sparks);
  function burst(sq: number): void {
    for (let i = 0; i < N; i++) {
      sparkPos.set([X(sq), 0.4, Z(sq)], i * 3);
      const a = fxRng.range(0, Math.PI * 2), v = fxRng.range(0.6, 2.6);
      sparkVel.set([Math.cos(a) * v, fxRng.range(1.5, 4.5), Math.sin(a) * v], i * 3);
    }
    sparkLife = 0.9; sparks.visible = true;
  }

  // ---- camera ----
  let angle = 0, angleTo = 0, orbit = 0, orbitAt = new THREE.Vector3(), orbitMix = 0;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function place(a: number, d: number, look: THREE.Vector3): void {
    const tall = camera.aspect < 1; // high enough that a piece hides little of the square behind, and far squares stay big enough to tap
    camera.position.set(look.x + Math.sin(a) * d * (tall ? 0.5 : 0.62), d * 1.15, look.z + Math.cos(a) * d * (tall ? 0.5 : 0.62));
    camera.lookAt(look.x + Math.sin(a) * 0.55, 0, look.z + Math.cos(a) * 0.55); // a little toward the player, which centres the board in the picture
    camera.updateMatrixWorld();
  }
  /** How far back the camera must be, looking from this angle, for the whole board and the tall pieces to be in the picture. */
  function fitAt(a: number): number {
    const v = new THREE.Vector3(), centre = new THREE.Vector3();
    for (let d = 6; d < 40; d += 0.1) {
      place(a, d, centre);
      if (EDGE.every(([x, y, z]) => { v.set(x, y, z).project(camera); return Math.abs(v.x) <= 0.99 && Math.abs(v.y) <= 0.98; })) return d;
    }
    return 40;
  }
  // Worked out for a quarter turn whenever the size changes: seen corner-on the board is wider, so the camera steps back as it swings.
  const EDGE: [number, number, number][] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) EDGE.push([4.52 * x, 0, 4.52 * z], [4.52 * x, -0.4, 4.52 * z], [3.7 * x, 1.45, 3.7 * z]);
  const STEPS = 12, dists: number[] = Array(STEPS + 1).fill(10);
  function fit(): void { for (let i = 0; i <= STEPS; i++) dists[i] = fitAt(i / STEPS * Math.PI / 2); }
  function aim(): void {
    const a = angle + orbit, q = ((a / (Math.PI / 2)) % 1 + 1) % 1 * STEPS, i = Math.min(STEPS - 1, Math.floor(q));
    const d = dists[i]! + (dists[i + 1]! - dists[i]!) * (q - i);
    place(a, d * (1 + orbitMix * 0.06), new THREE.Vector3().lerp(orbitAt, orbitMix * 0.07)); // the lap leans toward the king
  }

  const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let held = -1;
  let dirty = true, raf = 0, lastT = performance.now(), dead = false;
  const api: Board3D = {
    onCamera: () => {},
    onLost: () => {},
    get turning() { return angle !== angleTo; },
    get busy() { return slides.length > 0 || falls.length > 0; },
    show(pos, mk, move) {
      const same = pos === current && !move; // only the marks changed: leave a piece in flight alone
      if (!same && (pendingRebuild || slides.length)) { slides = []; for (const f of falls) scene.remove(f.o); falls = []; pendingRebuild = false; rebuild(); }
      const prev = current;
      current = pos; sel = mk.sel;
      if (!same && celebrating) { celebrating = false; orbit = 0; orbitMix = 0; aim(); api.onCamera(); }
      if (same) { /* nothing to move */ }
      else if (move && prev && at[move.from] && !calm) {
        const us = colorOf(move.piece), capSq = move.flag === 1 ? move.to + (us === WHITE ? 8 : -8) : move.to;
        const victim = at[capSq];
        if (victim) { at[capSq] = null; falls.push({ o: victim, t: 0 }); burst(capSq); }
        const go = (from: number, to: number, hop: number) => {
          const o = at[from];
          if (!o) return;
          at[from] = null; at[to] = o;
          const far = Math.hypot(X(to) - o.position.x, Z(to) - o.position.z); // from where it is: a dragged piece is nearly there
          slides.push({ o, fx: o.position.x, fz: o.position.z, tx: X(to), tz: Z(to), t: 0, dur: 0.22 + far * 0.035, hop: far < 0.75 ? hop * far : hop });
        };
        go(move.from, move.to, typeOf(move.piece) === KNIGHT ? 0.9 : 0.18);
        if (move.flag === 2) go(move.to + 1, move.to - 1, 0.7);
        if (move.flag === 3) go(move.to - 2, move.to + 1, 0.7);
        pendingRebuild = true;
      } else rebuild();
      for (let s = 0; s < 64; s++) {
        const m = marks[s]!, isLast = !!mk.last && (s === mk.last.from || s === mk.last.to), isHint = !!mk.hint && (s === mk.hint.from || s === mk.hint.to);
        m.visible = s === mk.sel || s === mk.check || isLast || isHint;
        m.material = s === mk.sel ? M.sel : s === mk.check ? M.check : isHint ? M.hint : M.last;
        const t = mk.targets.includes(s);
        dots[s]!.visible = t && !pos.b[s]; rings[s]!.visible = t && !!pos.b[s];
      }
      dirty = true;
    },
    side(color, instant) {
      angleTo = color === WHITE ? 0 : Math.PI;
      forWhite.visible = color === WHITE; forBlack.visible = color !== WHITE;
      if (instant || calm) angle = angleTo;
      orbitMix = 0; orbit = 0; celebrating = false;
      aim(); api.onCamera(); // the buttons must follow even when nothing animates
      dirty = true;
    },
    project(sq, piece) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      const v = new THREE.Vector3();
      const add = (x: number, y: number, z: number) => { v.set(x, y, z).project(camera); const px = (v.x + 1) / 2 * w, py = (1 - v.y) / 2 * h; l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py); };
      const k = 0.46; // a little inside the square, so neighbours don't overlap
      for (const [dx, dz] of [[-k, -k], [k, -k], [-k, k], [k, k]] as const) add(X(sq) + dx, 0, Z(sq) + dz);
      if (piece) add(X(sq), HEIGHT[typeOf(piece)]! * 0.4, Z(sq)); // part of the piece counts as its square
      v.set(X(sq), 0, Z(sq)).applyMatrix4(camera.matrixWorldInverse);
      return { left: l, top: t, width: r - l, height: b - t, z: Math.round(1000 + v.z * 10) };
    },
    pick(x, y) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      ray.setFromCamera(new THREE.Vector2(x / w * 2 - 1, 1 - y / h * 2), camera);
      const hit = ray.intersectObjects(at.filter((o): o is THREE.Group => !!o), true)[0];
      if (!hit) return -1;
      let o: THREE.Object3D | null = hit.object;
      while (o && !at.includes(o as THREE.Group)) o = o.parent;
      return o ? at.indexOf(o as THREE.Group) : -1;
    },
    ground(x, y) {
      ray.setFromCamera(new THREE.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera);
      const p = ray.ray.intersectPlane(floor, new THREE.Vector3());
      if (!p || Math.abs(p.x) >= 4 || Math.abs(p.z) >= 4) return -1;
      return Math.floor(p.z + 4) * 8 + Math.floor(p.x + 4);
    },
    carry(sq, x, y) {
      held = sq; dirty = true;
      if (sq < 0) { if (!slides.length) for (let s = 0; s < 64; s++) at[s]?.position.setX(X(s)).setZ(Z(s)); return; }
      ray.setFromCamera(new THREE.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera);
      const p = ray.ray.intersectPlane(floor, new THREE.Vector3());
      if (p) at[sq]?.position.setX(Math.max(-4.4, Math.min(4.4, p.x))).setZ(Math.max(-4.4, Math.min(4.4, p.z)));
    },
    celebrate(sq) { if (calm) return; orbitAt.set(X(sq), 0, Z(sq)); orbit = 0; celebrating = true; dirty = true; }, // one slow lap, then back where it started
    resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      fit(); aim(); api.onCamera(); dirty = true;
    },
    dispose() { dead = true; cancelAnimationFrame(raf); renderer.dispose(); },
  };
  let celebrating = false;

  function frame(now: number): void {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    if (canvas.clientWidth === 0) return; // hidden: Classic or the menu is showing
    let moving = false, camMoved = false;
    for (const s of slides) {
      s.t = Math.min(1, s.t + dt / s.dur);
      const e = s.t * s.t * (3 - 2 * s.t);
      s.o.position.set(s.fx + (s.tx - s.fx) * e, Math.sin(Math.PI * s.t) * s.hop, s.fz + (s.tz - s.fz) * e);
    }
    for (const f of falls) { f.t += dt / 0.3; const k = Math.max(0.001, 1 - f.t) * 0.88; f.o.scale.set(k, k, k); f.o.position.y = -0.2 * f.t; f.o.rotation.z = f.t * 0.8; }
    if (slides.length || falls.length) {
      moving = true;
      if (slides.every((s) => s.t >= 1) && falls.every((f) => f.t >= 1)) {
        for (const f of falls) scene.remove(f.o);
        slides = []; falls = [];
        if (pendingRebuild) { pendingRebuild = false; rebuild(); }
      }
    }
    for (let s = 0; s < 64; s++) { // the chosen piece lifts off the board
      const o = at[s];
      if (!o || slides.some((x) => x.o === o)) continue;
      const want = s === held ? 0.35 : s === sel ? 0.14 : 0, d = want - o.position.y;
      if (Math.abs(d) > 0.002) { o.position.y += d * Math.min(1, dt * 14); moving = true; } else o.position.y = want;
    }
    if (sparkLife > 0) {
      sparkLife -= dt; moving = true;
      for (let i = 0; i < N; i++) { sparkVel[i * 3 + 1]! -= 9 * dt; for (let k = 0; k < 3; k++) sparkPos[i * 3 + k]! += sparkVel[i * 3 + k]! * dt; }
      sparkGeo.attributes.position!.needsUpdate = true;
      (sparks.material as THREE.PointsMaterial).opacity = Math.max(0, sparkLife / 0.9);
      if (sparkLife <= 0) sparks.visible = false;
    }
    if (angle !== angleTo) { const step = dt * Math.PI / 0.75; angle = Math.abs(angleTo - angle) <= step ? angleTo : angle + Math.sign(angleTo - angle) * step; camMoved = true; } // half a turn in 0.75 s
    if (celebrating && orbit < Math.PI * 2) { orbit = Math.min(Math.PI * 2, orbit + dt * 0.9); orbitMix = Math.min(1, orbitMix + dt * 0.6) * (orbit > Math.PI * 1.7 ? Math.max(0, (Math.PI * 2 - orbit) / (Math.PI * 0.3)) : 1); camMoved = true; }
    if (camMoved) { aim(); api.onCamera(); }
    if (dirty || moving || camMoved) { renderer.render(scene, camera); dirty = false; }
  }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); api.onLost(true); });
  canvas.addEventListener("webglcontextrestored", () => { dirty = true; api.onLost(false); });
  aim();
  raf = requestAnimationFrame(frame);
  return api;
}
