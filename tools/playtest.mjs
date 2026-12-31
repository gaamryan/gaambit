#!/usr/bin/env node
// Plays a game the way a person would and says whether it works.
//   node tools/playtest.mjs --dir examples/arena/dist --script examples/arena/playtest.json
//   node tools/playtest.mjs --url http://localhost:5173 --script <file> [--out playtest-out] [--headed]
// Checks: loads, doesn't freeze, no errors, picture not blank, every "expect" is true, everything listed in "progress"
// really changes during play. Warns about buttons too small or off screen. Writes screenshots and report.json. Exit code 1 if anything fails.
import { chromium, devices } from "playwright";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

const { values: a } = parseArgs({ options: { dir: { type: "string" }, url: { type: "string" }, script: { type: "string" }, out: { type: "string", default: "playtest-out" }, headed: { type: "boolean", default: false } } });
if (!a.script || !(a.dir || a.url)) { console.error("Need --script and --dir (built game folder) or --url"); process.exit(2); }
const stop = (m) => { console.error(m); process.exit(2); };
let plan;
try { plan = JSON.parse(await readFile(a.script, "utf8")); } catch (e) { stop(`Can't use ${a.script}: ${e.message}`); }
const VIEWS = { desktop: { viewport: { width: 1280, height: 720 } }, phone: { ...devices["Pixel 7"] }, "phone-wide": { ...devices["Pixel 7 landscape"] } };
// A typo in the plan must never turn into a pass.
const only = (o, ok, where) => { for (const k of Object.keys(o)) if (!ok.includes(k)) stop(`${where}: "${k}" isn't something I know. Use: ${ok.join(", ")}`); };
only(plan, ["views", "seed", "progress", "steps", "loadTimeout", "note"], "plan");
const views = plan.views ?? ["desktop", "phone"];
if (!views.length) stop("plan: views is empty, so nothing would be tested");
for (const v of [...views, ...(plan.steps ?? []).flatMap((s) => s.view ?? [])]) if (!VIEWS[v]) stop(`"${v}" isn't a view. Use: ${Object.keys(VIEWS).join(", ")}`);
(plan.steps ?? []).forEach((s, i) => only(s, ["hold", "drag", "tap", "click", "mash", "ms", "wait", "run", "shot", "expect", "view", "dom", "note"], `step ${i + 1}`));
await mkdir(a.out, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary" };
let url = a.url, server;
if (a.dir) {
  const root = path.resolve(a.dir);
  server = createServer(async (q, r) => {
    let p;
    try { p = decodeURIComponent(new URL(q.url, "http://x").pathname); } catch { return r.writeHead(400).end(); }
    if (p.endsWith("/")) p += "index.html";
    const f = path.join(root, p);
    if (f !== root && !f.startsWith(root + path.sep)) return r.writeHead(403).end();
    const body = await readFile(f).catch(() => null);
    if (body) r.writeHead(200, { "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" }).end(body);
    else r.writeHead(p === "/favicon.ico" ? 204 : 404).end();
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  url = `http://127.0.0.1:${server.address().port}/`;
}

async function open() {
  const args = ["--autoplay-policy=no-user-gesture-required"];
  for (const channel of ["chromium", "chrome", "msedge"]) try { return await chromium.launch({ channel, headless: !a.headed, args }); } catch {}
  for (const executablePath of [process.env.PLAYTEST_BROWSER, "/opt/pw-browsers/chromium"].filter(Boolean)) try { return await chromium.launch({ executablePath, headless: !a.headed, args }); } catch {} // the cloud machine's own browser
  throw Error("No browser found. Run: npx playwright install chromium");
}
const report = { url, when: new Date().toISOString(), views: {} };
let bad = 0;

for (const view of views) {
  const browser = await open();
  const ctx = await browser.newContext(VIEWS[view]);
  const page = await ctx.newPage();
  const v = (report.views[view] = { fails: [], warnings: [], shots: [] });
  const fail = (m) => v.fails.push(m);
  page.on("pageerror", (e) => fail(`page error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") fail(`console: ${m.text().slice(0, 300)}`); });
  page.on("requestfailed", (r) => { if (r.failure()?.errorText !== "net::ERR_ABORTED") fail(`did not load: ${r.url()}`); });
  page.on("response", (r) => { if (r.status() >= 400) fail(`${r.status()}: ${r.url()}`); });
  const state = () => page.evaluate(() => globalThis.__GAME__?.state?.() ?? null);
  // Distinct colours on a small copy: 1 or 2 means a blank or broken picture.
  const colours = (png) => page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const im = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const c = new OffscreenCanvas(96, 96), x = c.getContext("2d");
      x.drawImage(im, 0, 0, 96, 96);
      const d = x.getImageData(0, 0, 96, 96).data, s = new Set();
      for (let i = 0; i < d.length; i += 4) s.add(((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3));
      return s.size;
  }, png.toString("base64"));
  const shot = async (name, dom) => {
    const file = path.join(a.out, `${view}-${name}.png`);
    const png = await page.screenshot({ path: file });
    v.shots.push(file);
    if ((await colours(png)) < 3) return fail(`${name}: picture looks blank`);
    if (dom || !(await page.evaluate(() => [...document.querySelectorAll("canvas")].some((c) => c.checkVisibility() && c.getBoundingClientRect().width > innerWidth / 3)))) return;
    // Text over a dead picture must not count: hide everything but the game itself and look again.
    const hide = await page.addStyleTag({ content: "body *:not(canvas){visibility:hidden!important}canvas{visibility:visible!important}" });
    const bare = await colours(await page.screenshot());
    await hide.evaluate((e) => e.remove());
    if (bare < 3) fail(`${name}: the game picture is blank behind the menus and text. If this is a menu screen, add "dom": true to the step`);
  };
  const seen = {};
  const look = async () => { const s = await state(); for (const k of plan.progress ?? []) (seen[k] ??= new Set()).add(JSON.stringify(s?.[k])); return s; };
  // If the game freezes, every question to the page waits forever. So each step has a time limit.
  let timer, tooLong;
  const frozen = new Promise((_, no) => { tooLong = no; });
  const now = (at, ms) => { clearTimeout(timer); timer = setTimeout(() => tooLong(Error(`FROZE at ${at}: no answer after ${Math.round(ms / 1000)} s`)), ms); };
  const play = async () => {
    now("loading", (plan.loadTimeout ?? 60000) + 15000);
    const t0 = Date.now();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => globalThis.__GAME__?.ready, null, { timeout: plan.loadTimeout ?? 60000 });
    v.loadMs = Date.now() - t0;
    if (plan.seed !== undefined) await page.evaluate((n) => __GAME__.seed?.(n), plan.seed);
    v.gpu = await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"); const e = g?.getExtension("WEBGL_debug_renderer_info"); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "none"; });
    v.softwareDrawing = /swiftshader|llvmpipe|software|none/i.test(v.gpu);
    await page.evaluate(() => { const w = (globalThis.__ft = []); let l = performance.now(); const f = (n) => { w.push(n - l); l = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const first = await look();
    for (const [i, s] of (plan.steps ?? []).entries()) {
      if (s.view && s.view !== view) continue;
      now(`step ${i + 1}`, (s.wait ?? 0) + (s.ms ?? 0) + 20000);
      const { width: W, height: H } = page.viewportSize();
      if (s.hold) { for (const k of s.hold) await page.keyboard.down(k); await page.waitForTimeout(s.ms ?? 500); }
      if (s.drag) {
        const [x1, y1, x2, y2] = s.drag;
        const cdp = await ctx.newCDPSession(page);
        const pt = (x, y) => [{ x: x * W, y: y * H }];
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(x1, y1) });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(x2, y2) });
        await page.waitForTimeout(s.ms ?? 500);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      }
      if (s.tap) await (VIEWS[view].hasTouch ? page.touchscreen.tap(s.tap[0] * W, s.tap[1] * H) : page.mouse.click(s.tap[0] * W, s.tap[1] * H));
      if (s.mash) { // press random keys, the same way every time
        let r = plan.seed ?? 1;
        const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
        const down = new Set(), end = Date.now() + (s.ms ?? 10000);
        while (Date.now() < end) {
          const k = s.mash[Math.floor(rnd() * s.mash.length)];
          await page.keyboard[down.has(k) ? "up" : "down"](k);
          down.has(k) ? down.delete(k) : down.add(k);
          await page.waitForTimeout(60 + rnd() * 240);
          await look();
        }
        for (const k of down) await page.keyboard.up(k);
      }
      if (s.click) await page.click(s.click, { timeout: 5000 }).catch((e) => { throw Error(`step ${i + 1}: could not click ${s.click}: ${e.message.split("\n").slice(0, 14).join(" | ")}`); });
      if (s.run) await page.evaluate(s.run);
      if (s.wait) await page.waitForTimeout(s.wait);
      if (s.shot) await shot(s.shot, s.dom);
      if (s.expect && !(await page.evaluate(`((s) => (${s.expect}))(__GAME__.state())`))) fail(`step ${i + 1}: expected ${s.expect}, got ${JSON.stringify(await state())}`);
      if (s.hold) for (const k of s.hold) await page.keyboard.up(k);
      await look();
      if (s.click || s.shot) {
        const ui = await page.evaluate(() => [...document.querySelectorAll("button,a,[role=button],input,select")].flatMap((e) => {
          const r = e.getBoundingClientRect();
          if (!e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) || !r.width) return [];
          const n = (e.textContent || e.id || e.tagName).trim().slice(0, 30), out = [];
          if (r.right < 1 || r.bottom < 1 || r.left > innerWidth - 1 || r.top > innerHeight - 1) out.push(`off screen: ${n}`);
          if (navigator.maxTouchPoints && Math.min(r.width, r.height) < 44) out.push(`too small to tap (${Math.round(r.width)}x${Math.round(r.height)}): ${n}`);
          return out;
        }));
        for (const w of ui) if (!v.warnings.includes(w)) v.warnings.push(w);
      }
    }
    now("the end", 20000);
    v.start = first; v.end = await look();
    for (const k of plan.progress ?? []) if (seen[k].size < 2) fail(`no progress: "${k}" stayed at ${[...seen[k]][0]} the whole time`);
    const ft = (await page.evaluate(() => __ft)).slice(5).sort((x, y) => x - y);
    v.fps = { typical: Math.round(1000 / ft[ft.length >> 1]), worst5percent: Math.round(1000 / ft[Math.floor(ft.length * 0.95)]) };
    if (v.softwareDrawing) v.warnings.push("no graphics card here: ignore the frame rate, test speed on a real device");
    if (first && !(plan.steps ?? []).length) v.warnings.push("no steps: nothing was actually played");
    if (!first) v.warnings.push("game has no __GAME__.state(): progress could not be checked");
  };
  try {
    await Promise.race([play(), frozen]);
  } catch (e) {
    fail(String(e.message).split("\n")[0]);
    if (!/^FROZE/.test(e.message)) await Promise.race([shot("failed", true).catch(() => {}), new Promise((ok) => setTimeout(ok, 5000))]);
  }
  clearTimeout(timer);
  v.fails = [...new Set(v.fails)];
  bad += v.fails.length;
  console.log(`${v.fails.length ? "FAIL" : "PASS"} ${view}  load ${v.loadMs ?? "?"}ms  fps ${v.fps?.typical ?? "?"}/${v.fps?.worst5percent ?? "?"}${v.softwareDrawing ? " (software)" : ""}`);
  for (const f of v.fails) console.log("  x " + f);
  for (const w of v.warnings) console.log("  ! " + w);
  await Promise.race([browser.close(), new Promise((ok) => setTimeout(ok, 5000))]);
}
server?.close();
await writeFile(path.join(a.out, "report.json"), JSON.stringify(report, null, 2));
console.log(`Report: ${path.join(a.out, "report.json")}`);
process.exit(bad ? 1 : 0);
