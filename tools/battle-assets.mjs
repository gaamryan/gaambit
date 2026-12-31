#!/usr/bin/env node
// Copies the models Battle uses into public/battle/, keeping only the animation clips it plays.
// Source: the npm package @nice2dev/assets-3d-games 1.1.0, unpacked, which holds KayKit models by Kay Lousberg (CC0).
//   npm pack @nice2dev/assets-3d-games@1.1.0 && tar xzf nice2dev-*.tgz
//   (in a folder outside this repo) npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions
//   GT=<that folder> node tools/battle-assets.mjs <unpacked>/package/files
import { cp, mkdir, rm, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const src = process.argv[2], out = path.resolve("public/battle");
const req = createRequire(path.join(path.resolve(process.env.GT ?? "."), "x.js"));
const load = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await load("@gltf-transform/core"), { ALL_EXTENSIONS } = await load("@gltf-transform/extensions"), { prune } = await load("@gltf-transform/functions");
const { MODELS, CLIPS } = JSON.parse(await readFile("tools/battle-assets.json", "utf8"));
await rm(out, { recursive: true, force: true });
for (const f of MODELS) { await mkdir(path.dirname(path.join(out, f)), { recursive: true }); await cp(path.join(src, f), path.join(out, f)); }
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [file, names] of Object.entries(CLIPS)) {
  const doc = await io.read(path.join(src, "kaykit-animations", file)), left = new Set(names);
  for (const a of doc.getRoot().listAnimations()) if (!left.delete(a.getName())) a.dispose();
  if (left.size) throw Error(`${file} has no ${[...left].join(", ")}`);
  await doc.transform(prune({ keepLeaves: true }));
  await mkdir(path.join(out, "clips"), { recursive: true });
  await io.write(path.join(out, "clips", file), doc);
}
