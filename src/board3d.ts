// The Modern board: a real 3D set in three.js. Pieces are turned on a lathe in code, so there are no model files.
// It only draws. Rules stay in chess.ts, and clicks still land on the page's 64 square buttons, which main.ts
// lays over the picture using project().
import * as THREE from "three";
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
  /** Slow circle round a square: the end of the game. */
  celebrate(sq: number): void;
  resize(): void;
  /** Called whenever the camera moved, so the buttons can follow. */
  onCamera: () => void;
  readonly busy: boolean;
  dispose(): void;
}

const fxRng = new Rng(7);
const X = (s: number) => (s & 7) - 3.5, Z = (s: number) => (s >> 3) - 3.5;

// ---- piece shapes: [radius, height] pairs spun round the middle ----
const FOOT: [number, number][] = [[0, 0], [0.34, 0], [0.36, 0.05], [0.34, 0.12], [0.26, 0.18]];
const PROFILE: Record<number, [number, number][]> = {
  [PAWN]: [...FOOT, [0.13, 0.42], [0.2, 0.48], [0.12, 0.54], [0.17, 0.6], [0.2, 0.7], [0.17, 0.8], [0.09, 0.87], [0, 0.89]],
  [ROOK]: [...FOOT, [0.2, 0.3], [0.19, 0.7], [0.28, 0.76], [0.28, 1.0], [0.2, 1.0], [0.2, 0.9], [0, 0.9]],
  [BISHOP]: [...FOOT, [0.13, 0.6], [0.21, 0.66], [0.12, 0.72], [0.17, 0.86], [0.16, 1.0], [0.07, 1.13], [0.05, 1.17], [0.08, 1.21], [0.05, 1.26], [0, 1.27]],
  [QUEEN]: [...FOOT, [0.14, 0.75], [0.23, 0.82], [0.13, 0.88], [0.19, 1.15], [0.26, 1.32], [0.18, 1.3], [0.1, 1.36], [0.09, 1.42], [0.05, 1.46], [0, 1.47]],
  [KING]: [...FOOT, [0.15, 0.8], [0.25, 0.88], [0.14, 0.94], [0.22, 1.24], [0.27, 1.36], [0.13, 1.39], [0, 1.39]],
  [KNIGHT]: [...FOOT, [0.2, 0.28], [0.22, 0.34], [0, 0.36]],
};
export const HEIGHT = [0, 0.89, 1.2, 1.27, 1.0, 1.47, 1.62];

function geometry(type: number): THREE.BufferGeometry[] {
  const lathe = new THREE.LatheGeometry(PROFILE[type]!.map(([r, h]) => new THREE.Vector2(r, h)), 28);
  if (type === KING) { // a cross big enough to read from above
    const up = new THREE.BoxGeometry(0.09, 0.36, 0.09).translate(0, 1.55, 0), across = new THREE.BoxGeometry(0.28, 0.09, 0.09).translate(0, 1.58, 0);
    return [lathe, up, across];
  }
  if (type === QUEEN) { // a ring of beads for the crown, so she isn't mistaken for the king
    const beads: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) beads.push(new THREE.SphereGeometry(0.05, 10, 8).translate(Math.cos(i * Math.PI / 4) * 0.24, 1.36, Math.sin(i * Math.PI / 4) * 0.24));
    return [lathe, ...beads];
  }
  if (type === ROOK) { // battlements
    const teeth: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) teeth.push(new THREE.BoxGeometry(0.13, 0.14, 0.1).translate(0, 1.05, 0.23).rotateY(i * Math.PI / 3));
    return [lathe, ...teeth];
  }
  if (type === KNIGHT) {
    const pts: [number, number][] = [[0.2, 0.32], [0.26, 0.6], [0.23, 0.9], [0.13, 1.12], [0.07, 1.3], [0, 1.14], [-0.1, 1.1], [-0.34, 0.86], [-0.37, 0.74], [-0.31, 0.65], [-0.15, 0.75], [-0.08, 0.6], [-0.2, 0.32]]; // mane, ear, forehead, muzzle, jaw, chest
    const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const head = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }).translate(0, 0, -0.13);
    return [lathe, head];
  }
  return [lathe];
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
  const ivory = mat(0xfff6e6, 0.35, 0.05), ebony = mat(0x2a2733, 0.3, 0.25);
  const GEO = [null, PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING].map((t) => (t ? geometry(t) : []));
  function build(p: number): THREE.Group {
    const g = new THREE.Group();
    for (const geo of GEO[typeOf(p)]!) { const m = new THREE.Mesh(geo, colorOf(p) ? ebony : ivory); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    if (typeOf(p) === KNIGHT) g.rotation.y = (colorOf(p) === WHITE ? -Math.PI / 2 : Math.PI / 2) + 0.7; // turned a little, so the head reads from behind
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
  let dist = 10;
  function place(a: number, d: number, look: THREE.Vector3): void {
    const flat = camera.aspect < 1 ? 0.45 : 0.8; // a tall screen looks more straight down, so far squares stay big enough to tap
    camera.position.set(look.x + Math.sin(a) * d * flat, d * (camera.aspect < 1 ? 1.25 : 1.05), look.z + Math.cos(a) * d * flat);
    camera.lookAt(look.x, 0.2, look.z);
    camera.updateMatrixWorld();
  }
  /** Back the camera off until the whole board, and the tall pieces on the far row, are inside the picture. */
  function fit(): void {
    const v = new THREE.Vector3(), centre = new THREE.Vector3();
    for (dist = 6; dist < 40; dist += 0.25) {
      place(0, dist, centre);
      let ok = true;
      for (const [x, y, z] of [[-4.55, 0, 4.55], [4.55, 0, 4.55], [-4.55, 0, -4.55], [4.55, 0, -4.55], [-3.5, 1.7, -3.5], [3.5, 1.7, -3.5], [-3.9, 1.1, 3.5], [3.9, 1.1, 3.5]] as const) {
        v.set(x, y, z).project(camera);
        if (Math.abs(v.x) > 0.99 || Math.abs(v.y) > 0.98) { ok = false; break; }
      }
      if (ok) break;
    }
  }
  function aim(): void {
    place(angle + orbit, dist * (1 + orbitMix * 0.12), new THREE.Vector3().lerp(orbitAt, orbitMix * 0.15)); // the lap backs off a little so nothing is cut
  }

  const ray = new THREE.Raycaster();
  let dirty = true, raf = 0, lastT = performance.now(), dead = false;
  const api: Board3D = {
    onCamera: () => {},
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
          const far = Math.hypot(X(to) - X(from), Z(to) - Z(from));
          slides.push({ o, fx: X(from), fz: Z(from), tx: X(to), tz: Z(to), t: 0, dur: 0.22 + far * 0.035, hop });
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
      const want = s === sel ? 0.28 : 0, d = want - o.position.y;
      if (Math.abs(d) > 0.002) { o.position.y += d * Math.min(1, dt * 14); moving = true; } else o.position.y = want;
    }
    if (sparkLife > 0) {
      sparkLife -= dt; moving = true;
      for (let i = 0; i < N; i++) { sparkVel[i * 3 + 1]! -= 9 * dt; for (let k = 0; k < 3; k++) sparkPos[i * 3 + k]! += sparkVel[i * 3 + k]! * dt; }
      sparkGeo.attributes.position!.needsUpdate = true;
      (sparks.material as THREE.PointsMaterial).opacity = Math.max(0, sparkLife / 0.9);
      if (sparkLife <= 0) sparks.visible = false;
    }
    if (angle !== angleTo) { const step = dt * Math.PI / 0.9; angle = Math.abs(angleTo - angle) <= step ? angleTo : angle + Math.sign(angleTo - angle) * step; camMoved = true; } // half a turn in 0.9 s
    if (celebrating && orbit < Math.PI * 2) { orbit = Math.min(Math.PI * 2, orbit + dt * 0.9); orbitMix = Math.min(1, orbitMix + dt * 0.6) * (orbit > Math.PI * 1.7 ? Math.max(0, (Math.PI * 2 - orbit) / (Math.PI * 0.3)) : 1); camMoved = true; }
    if (camMoved) { aim(); api.onCamera(); }
    if (dirty || moving || camMoved) { renderer.render(scene, camera); dirty = false; }
  }
  aim();
  raf = requestAnimationFrame(frame);
  return api;
}
