// Writes the posts not sorted yet to pending/<n>.json, at most about 30 KB each. Prints how many
// files, and how many posts were left out without asking a model (the team's, and messages too short to say anything).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { posts, items, save, dir, byTeam, clean, outside, sourceOf } from "./lib.mjs";
const all = posts(), done = items(), batches = [];
let size = Infinity, skipped = 0;
for (const p of all.values()) {
  if (done[p.id]) continue;
  // A message in a conversation too short to say anything on its own is only context for others.
  if (!p.author || byTeam(p) || (sourceOf(p) !== "x" && clean(p.text).length < 25)) { done[p.id] = { kind: "none" }; skipped++; continue; }
  const row = { id: p.id, from: sourceOf(p), post: { ...(p.before ? { before: p.before } : {}), text: clean(p.text).slice(0, 1500), media: p.media.map((m) => m.type), links: outside(p).slice(0, 3), about: p.refers.map((r) => r.type + ": " + clean(r.text).slice(0, 250)) } };
  const bytes = Buffer.byteLength(JSON.stringify(row));
  if (size + bytes > 30_000) { batches.push([]); size = 0; }
  batches.at(-1).push(row);
  size += bytes;
}
if (skipped) save("items.json", done);
rmSync(join(dir, "pending"), { recursive: true, force: true });
mkdirSync(join(dir, "pending"));
batches.forEach((b, i) => writeFileSync(join(dir, "pending", i + ".json"), JSON.stringify(b)));
console.log(JSON.stringify({ files: batches.length, skipped }));
