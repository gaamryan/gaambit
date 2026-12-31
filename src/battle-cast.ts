// Battle mode's cast: which model plays which piece, what it wears and holds, and the Actor that moves it.
// Models are KayKit by Kay Lousberg (CC0), copied by tools/battle-assets.mjs. Crowns, mitres and colours are ours, made here.
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING, WHITE, colorOf, typeOf } from "./chess.ts";

type Rig = "m" | "l";
interface Look { file: string; rig: Rig; size: number; hide?: string[]; right?: string; left?: string; hat?: "crown" | "mitre"; horse?: string; tower?: boolean; tint?: (h: number, s: number, l: number) => [number, number, number]; idle: string }
const K = "kaykit-adventurers/", S = "kaykit-skeletons/", W = "kaykit-weapons/", H = "kaykit-hexagon/";
const near = (h: number, a: number, b: number) => h >= a && h <= b;
// The living wear blue and gold, the bones wear crimson: hues are swapped on the models' own colour sheets.
const toBlue = (h: number, s: number, l: number): [number, number, number] => (s > 0.25 && (near(h, 0.68, 0.98) || h < 0.02) ? [0.6, s, l] : [h, s, l]);
const toCream = (h: number, s: number, l: number): [number, number, number] => (s > 0.2 && near(h, 0.22, 0.5) ? [0.12, 0.45, Math.min(0.95, l * 0.9 + 0.5)] : [h, s, l]);
const toCrimson = (h: number, s: number, l: number): [number, number, number] => (s > 0.12 && near(h, 0.62, 0.95) ? [0.98, Math.min(0.75, s * 1.7), l * 0.9] : [h, s, l]);
const toRaven = (h: number, s: number, l: number): [number, number, number] => (near(h, 0.5, 0.61) && l > 0.5 ? [0.95, 0.4, l * 0.26] : toCrimson(h, s, l)); // dark hair, so the bone face shows from the side
export const CAST: Record<number, Look>[] = [
  {
    [PAWN]: { file: K + "ranger", rig: "m", size: 0.5, hide: ["Quiver"], right: W + "spear-a", left: W + "shield-b", idle: "Idle_A" },
    [KNIGHT]: { file: K + "knight", rig: "m", size: 0.44, right: W + "sword-e", left: W + "shield-b", horse: H + "horse-f", tint: toBlue, idle: "Sit_Chair_Idle" },
    [BISHOP]: { file: K + "rogue-hooded", rig: "m", size: 0.56, hide: ["Mask"], right: W + "staff-d", hat: "mitre", tint: toCream, idle: "Idle_A" },
    [ROOK]: { file: K + "barbarian-large", rig: "l", size: 0.38, hide: ["BearHat", "BearPelt", "Shoulderpad"], tower: true, idle: "Idle_A" },
    [QUEEN]: { file: K + "mage", rig: "m", size: 0.6, hide: ["Hat"], right: W + "wand-a", hat: "crown", tint: toBlue, idle: "Idle_A" },
    [KING]: { file: K + "engineer", rig: "m", size: 0.65, hide: ["Backpack", "Goggles"], right: W + "sword-2handed-color", hat: "crown", idle: "Idle_A" },
  },
  {
    [PAWN]: { file: S + "skeleton-minion", rig: "m", size: 0.5, right: W + "skeleton-blade", left: W + "skeleton-shield-small-a", tint: toCrimson, idle: "Idle_A" },
    [KNIGHT]: { file: S + "skeleton-rogue", rig: "m", size: 0.44, right: W + "skeleton-axe", horse: H + "horse-g", tint: toCrimson, idle: "Sit_Chair_Idle" },
    [BISHOP]: { file: S + "skeleton-mage", rig: "m", size: 0.56, hide: ["Hat"], right: W + "skeleton-staff", hat: "mitre", tint: toCrimson, idle: "Idle_A" },
    [ROOK]: { file: S + "skeleton-golem", rig: "l", size: 0.38, tower: true, tint: toCrimson, idle: "Idle_A" },
    [QUEEN]: { file: S + "necromancer", rig: "m", size: 0.6, hide: ["Crown"], right: W + "skeleton-scythe", hat: "crown", tint: toRaven, idle: "Idle_A" },
    [KING]: { file: S + "skeleton-warrior", rig: "m", size: 0.65, hide: ["Helmet"], right: W + "skeleton-golem-axe", hat: "crown", tint: toCrimson, idle: "Idle_A" },
  },
];
const CLIP_FILES = ["general", "movement-basic", "movement-advanced", "combat-melee", "combat-ranged", "simulation", "special"].map((n) => `rig-medium-${n}`).concat(["combat-melee", "general", "movement-advanced", "movement-basic", "simulation"].map((n) => `rig-large-${n}`));
export const HEIGHT3 = [0, 1.0, 1.35, 1.35, 1.35, 1.3, 1.45]; // how tall each stands on the board, for clicks

const UPPER = /^(spine|chest|head|upperarm|lowerarm|wrist|hand)/;
export class Cast {
  private protos = new Map<number, { obj: THREE.Object3D; look: Look }>();
  readonly clips = new Map<string, THREE.AnimationClip>();
  private upper = new Map<string, THREE.AnimationClip>();
  private legs: THREE.AnimationClip | null = null;

  static async load(base: string, progress: (done: number, all: number) => void): Promise<Cast> {
    const cast = new Cast(), loader = new GLTFLoader(), files = new Map<string, GLTF>();
    const want = new Set<string>(CLIP_FILES.map((f) => `clips/${f}`));
    for (const side of CAST) for (const l of Object.values(side)) for (const f of [l.file, l.right, l.left, l.horse, l.tower ? H + "building-tower-base" : "", l.horse ? H + "horse-saddle" : ""]) if (f) want.add(f);
    let done = 0;
    await Promise.all([...want].map(async (f) => { for (let tries = 1; ; tries++) try { files.set(f, await loader.loadAsync(`${base}${f}.glb`)); break; } catch (e) { if (tries === 3) throw e; await new Promise((r) => setTimeout(r, 400 * tries)); } // one lost download should not cost the whole army
       progress(++done, want.size); }));
    for (const f of CLIP_FILES) for (const c of files.get(`clips/${f}`)!.animations) cast.clips.set((f.includes("large") ? "l:" : "m:") + c.name, c);
    for (const color of [0, 1]) for (const type of [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING]) cast.protos.set(type | (color << 3), { obj: dress(CAST[color]![type]!, color, files), look: CAST[color]![type]! });
    return cast;
  }
  spawn(piece: number): Actor {
    const p = this.protos.get(piece)!;
    return new Actor(this, piece, p.look, clone(p.obj) as THREE.Group);
  }
  clip(rig: Rig, name: string, upperOnly: boolean): THREE.AnimationClip | undefined {
    const c = this.clips.get(`${rig}:${name}`);
    if (!c || !upperOnly) return c;
    let u = this.upper.get(name);
    if (!u) { u = new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => UPPER.test(t.name) && !t.name.endsWith("position"))); this.upper.set(name, u); }
    return u;
  }
  /** Sitting, from the waist down. */
  seat(): THREE.AnimationClip {
    const c = this.clips.get("m:Sit_Chair_Idle")!;
    return (this.legs ??= new THREE.AnimationClip("seat", c.duration, c.tracks.filter((t) => !UPPER.test(t.name))));
  }
}

const gold = new THREE.MeshStandardMaterial({ color: 0xffc93c, roughness: 0.3, metalness: 0.55, emissive: 0x5a3a00 });
const bone = new THREE.MeshStandardMaterial({ color: 0x8c1f33, roughness: 0.35, metalness: 0.6, emissive: 0x2a0008 });
const cloth = [new THREE.MeshStandardMaterial({ color: 0xfff4d8, roughness: 0.7, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: 0x3a1420, roughness: 0.7, side: THREE.DoubleSide })];
export function crown(color: number): THREE.Group {
  const g = new THREE.Group(), m = color === WHITE ? gold : bone;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.17, 16, 1, true), m); (band.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide; g.add(band);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), m), gem = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), color === WHITE ? bone : gold);
    spike.position.set(Math.cos(a) * 0.39, 0.2, Math.sin(a) * 0.39); gem.position.set(Math.cos(a) * 0.41, 0.36, Math.sin(a) * 0.41); g.add(spike, gem);
  }
  g.name = "crown";
  return g;
}
function mitre(color: number): THREE.Group {
  const g = new THREE.Group(), s = new THREE.Shape([[-0.36, 0], [0.36, 0], [0.42, 0.4], [0, 0.95], [-0.42, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, steps: 1 }).translate(0, 0, -0.3), at = geo.attributes.position!;
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) * Math.max(0.1, 1 - at.getY(i) * 0.95)); // both faces lean in to meet at the point
  geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, cloth[color]));
  const trim = color === WHITE ? gold : bone;
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.42, 0.13, 16), trim));
  const up = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.05), trim), across = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.05), trim);
  for (const o of [up, across]) { o.position.set(0, o === up ? 0.4 : 0.45, 0.24); o.rotation.x = -0.3; g.add(o); }
  return g;
}
const sheets = new Map<string, THREE.Texture>();
/** A copy of a model's colour sheet with some hues moved. */
function recolour(t: THREE.Texture, fn: NonNullable<Look["tint"]>): THREE.Texture {
  const key = `${t.name || (t.source.data as { width: number }).width}|${fn.name}`, had = sheets.get(key);
  if (had) return had;
  const im = t.image as ImageBitmap, c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
  const g = c.getContext("2d")!; g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), col = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
  for (let i = 0; i < d.data.length; i += 4) {
    col.setRGB(d.data[i]! / 255, d.data[i + 1]! / 255, d.data[i + 2]! / 255).getHSL(hsl);
    const [h, s, l] = fn(hsl.h, hsl.s, hsl.l);
    col.setHSL(h, s, l); d.data[i] = col.r * 255; d.data[i + 1] = col.g * 255; d.data[i + 2] = col.b * 255;
  }
  g.putImageData(d, 0, 0);
  const out = new THREE.CanvasTexture(c); out.flipY = t.flipY; out.colorSpace = t.colorSpace; out.magFilter = t.magFilter; out.minFilter = t.minFilter;
  sheets.set(key, out);
  return out;
}
function dress(look: Look, color: number, files: Map<string, GLTF>): THREE.Group {
  const body = new THREE.Group(), me = clone(files.get(look.file)!.scene) as THREE.Group;
  me.name = "person"; me.scale.setScalar(look.size);
  const drop: THREE.Object3D[] = [];
  me.traverse((o) => {
    if (look.hide?.some((h) => o.name.includes(h))) drop.push(o);
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let mt = (m.material as THREE.MeshStandardMaterial).clone();
    if (mt.map && look.tint) mt.map = recolour(mt.map, look.tint);
    mt.roughness = 0.75; mt.metalness = 0.05; m.material = mt;
  });
  for (const o of drop) o.removeFromParent();
  const bone = (n: string) => me.getObjectByName(n) ?? me.getObjectByName(n.replace(".", ""))!;
  const hold = (f: string | undefined, slot: string) => { if (f) bone(slot).add(files.get(f)!.scene.children[0]!.children[0]!.clone()); };
  hold(look.right, "handslot.r"); hold(look.left, "handslot.l");
  const head = bone("head");
  if (look.hat === "crown") { const c = crown(color); c.position.y = 1.02; c.scale.setScalar(1.15); head.add(c); }
  if (look.hat === "mitre") { const c = mitre(color); c.position.y = 0.98; c.scale.setScalar(0.85); head.add(c); }
  if (look.tower) {
    const t = files.get(H + "building-tower-base")!.scene.children[0]!.clone(); t.name = "tower"; t.scale.setScalar(2.1);
    t.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { const mt = (m.material as THREE.MeshStandardMaterial).clone(); if (color) { mt.map = recolour(mt.map!, darkStone); } m.material = mt; } });
    t.position.y = -0.75; bone("chest").add(t);
  }
  if (look.horse) {
    const horse = files.get(look.horse)!.scene.children[0]!.clone(), saddle = files.get(H + "horse-saddle")!.scene.children[0]!.clone(), h = new THREE.Group();
    h.name = "horse"; h.add(horse, saddle); h.scale.setScalar(1.55); body.add(h);
    me.position.set(0, 0.42, -0.08);
  }
  body.add(me);
  body.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return body;
}
function darkStone(h: number, s: number, l: number): [number, number, number] { return near(h, 0.5, 0.68) && s > 0.35 ? [0.98, 0.7, l * 0.8] : [0.93, Math.min(0.25, s), l * 0.5]; }

/** One piece on the board. `root` is where it stands and faces; `body` is for squashing, hopping and rocking. */
export class Actor {
  readonly root = new THREE.Group();
  readonly body: THREE.Group;
  readonly person: THREE.Object3D;
  readonly mixer: THREE.AnimationMixer;
  readonly rig: Rig;
  readonly type: number;
  readonly color: number;
  horse: THREE.Object3D | null;
  piece: number;
  mood: "" | "nervous" | "panic" = "";
  /** True while a script is telling it what to do, so idle fidgets leave it alone. */
  acting = false;
  gallop = 0;
  private cast: Cast;
  private look: Look;
  private now: THREE.AnimationAction | null = null;
  private legs: THREE.AnimationAction | null = null;
  constructor(cast: Cast, piece: number, look: Look, body: THREE.Group) {
    this.cast = cast; this.piece = piece; this.look = look; this.body = body; this.rig = look.rig; this.type = typeOf(piece); this.color = colorOf(piece);
    this.root.add(body); this.root.userData.piece = piece;
    this.person = body.getObjectByName("person")!; this.horse = body.getObjectByName("horse") ?? null;
    this.mixer = new THREE.AnimationMixer(this.person);
    if (this.horse) { this.legs = this.mixer.clipAction(cast.seat()); this.legs.play(); } // the seat holds the legs; other clips move everything above
    this.rest(0);
    this.mixer.update((piece * 7919 + Math.abs(body.id * 31)) % 100 / 37); // so the ranks don't breathe in step
  }
  has(name: string): boolean { return !!this.cast.clip(this.rig, name, !!this.horse); }
  /** Play a clip. Returns how long it lasts. */
  play(name: string, o: { loop?: boolean; rate?: number; fade?: number; from?: number } = {}): number {
    const c = this.cast.clip(this.rig, name, !!this.horse);
    if (!c) return 0;
    const a = this.mixer.clipAction(c), fade = o.fade ?? 0.12, rate = o.rate ?? 1;
    if (this.now && this.now !== a) this.now.fadeOut(fade);
    a.reset(); a.time = o.from ?? 0; a.setLoop(o.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = true; a.timeScale = rate; a.setEffectiveWeight(1);
    if (this.now !== a && fade) a.fadeIn(fade);
    a.play(); this.now = a;
    return (c.duration - (o.from ?? 0)) / rate;
  }
  rest(fade = 0.25): void {
    if (this.horse) { this.play("Sit_Chair_Idle", { loop: true, fade }); return; }
    this.play(this.mood === "panic" ? "Running_A" : this.mood === "nervous" && this.rig === "m" ? "Crouching" : this.look.idle, { loop: true, fade, rate: this.mood === "panic" ? 1.5 : 1 });
  }
  /** Off the horse: it becomes an ordinary walker and the horse is handed back. */
  dismount(): THREE.Object3D | null {
    const h = this.horse;
    if (!h) return null;
    this.horse = null; this.legs?.stop(); this.legs = null; this.now = null; this.person.position.set(0, 0, 0);
    return h;
  }
  free(): void { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.person); }
}
