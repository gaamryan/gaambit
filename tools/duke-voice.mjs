#!/usr/bin/env node
// Turns ElevenLabs takes into one small mp3 per Duke line.
//   node tools/duke-voice.mjs <status.json>
// status.json is the saved answer of the ElevenLabs flow status call: each take reads several lines from src/duke.ts,
// separated by "[long pause]", and comes with word timings. We cut on those timings and check every cut against the script.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { DUKE } from "../src/duke.ts";

const status = JSON.parse(await readFile(process.argv[2], "utf8"));
const ids = new Map(); // line text -> file id, e.g. hello_0
for (const [k, lines] of Object.entries(DUKE)) lines.forEach((t, i) => ids.set(t, `${k}_${i}`));
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
await mkdir("public/voice", { recursive: true });
await mkdir("/tmp/duke/raw", { recursive: true });
const done = new Set(), problems = [];
for (const m of status.media) {
  const raw = `/tmp/duke/raw/${m.generation_id}.mp3`;
  await writeFile(raw, Buffer.from(await (await fetch(m.url)).arrayBuffer()));
  const lines = m.prompt.split(/\s*\[long pause\]\s*/).map((s) => s.trim()).filter(Boolean);
  const groups = [[]];
  for (const w of m.words) {
    if (/^\[long$/.test(w.text)) { groups.push([]); continue; }
    if (/^pause\]$/.test(w.text)) continue;
    groups.at(-1).push(w);
  }
  const spoken = groups.filter((g) => g.length);
  if (spoken.length !== lines.length) { problems.push(`${m.generation_id}: ${spoken.length} spoken parts for ${lines.length} lines`); continue; }
  spoken.forEach((g, i) => {
    const line = lines[i], id = ids.get(line);
    if (!id) return problems.push(`not in duke.ts: ${line}`);
    if (norm(g.map((w) => w.text).join(" ")) !== norm(line)) return problems.push(`${id}: heard "${g.map((w) => w.text).join(" ")}"`);
    const next = spoken[i + 1]?.[0]?.start ?? m.duration_secs;
    const from = Math.max(0, g[0].start - 0.06), to = Math.min(g.at(-1).end + 0.35, next - 0.05, m.duration_secs), len = to - from;
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(from), "-t", String(len), "-i", raw,
      "-af", `afade=t=in:d=0.02,afade=t=out:st=${Math.max(0, len - 0.12)}:d=0.12,loudnorm=I=-18:TP=-1.5`, "-ac", "1", "-ar", "44100", "-b:a", "64k", `public/voice/${id}.mp3`]);
    done.add(id);
  });
}
const missing = [...ids.values()].filter((id) => !done.has(id));
console.log(`${done.size} of ${ids.size} lines cut.`, missing.length ? `Missing: ${missing.join(", ")}` : "None missing.");
if (problems.length) { console.log(problems.join("\n")); process.exit(1); }
