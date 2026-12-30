// Takes the decision model's labels (answers.json: [{ id, kind }]) into items.json. Unknown ids and kinds are dropped.
import { rmSync } from "node:fs";
import { join } from "node:path";
import { posts, items, save, read, dir, KINDS } from "./lib.mjs";
const all = posts(), done = items(), count = {};
for (const a of read("answers.json", [])) {
  if (!all.has(a.id) || done[a.id] || !KINDS.includes(a.kind)) continue;
  done[a.id] = { kind: a.kind };
  count[a.kind] = (count[a.kind] ?? 0) + 1;
}
save("items.json", done);
rmSync(join(dir, "answers.json"), { force: true });
rmSync(join(dir, "pending"), { recursive: true, force: true });
console.log(JSON.stringify(count));
