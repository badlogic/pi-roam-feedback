// What the page shows that is not English (the Everything list too, but the team's posts). `node translate.mjs` writes it to pending/t<n>.json (at most 20 posts each)
// and prints how many files; `node translate.mjs apply` takes translations.json ([{ id, en }]) into items.json and
// prints how many. X says a post's language; one from elsewhere counts when much of it is in another script.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { posts, items, save, read, dir, byTeam, clean, sourceOf } from "./lib.mjs";
const all = posts(), sorted = items();
const ENGLISH = new Set(["en", "zxx", "und", "art", "qme", "qam", "qht", "qst", "qct"]);
const foreign = (p) => {
  if (sourceOf(p) === "x") return !ENGLISH.has(p.lang);
  const letters = clean(p.text).match(/\p{L}/gu) ?? [];
  return letters.length > 5 && letters.filter((c) => !/\p{Script=Latin}/u.test(c)).length > letters.length / 5;
};
if (process.argv[2] === "apply") {
  let n = 0;
  for (const { id, en } of read("translations.json", [])) {
    if (!sorted[id] || sorted[id].en) continue;
    sorted[id].en = String(en).slice(0, 4000);
    n++;
  }
  save("items.json", sorted);
  rmSync(join(dir, "translations.json"), { force: true });
  rmSync(join(dir, "pending"), { recursive: true, force: true });
  console.log(n);
} else {
  const since = Date.now() - 30 * 86_400_000;
  const rows = [...all.values()].filter((p) => sorted[p.id] && !sorted[p.id].en && p.author && Date.parse(p.at) > since && !byTeam(p) && foreign(p) && clean(p.text) !== "").map((p) => ({ id: p.id, text: clean(p.text).slice(0, 3000).toWellFormed() }));
  rmSync(join(dir, "pending"), { recursive: true, force: true });
  mkdirSync(join(dir, "pending"));
  let n = 0;
  for (let i = 0; i < rows.length; i += 20) writeFileSync(join(dir, "pending", "t" + n++ + ".json"), JSON.stringify(rows.slice(i, i + 20)));
  console.log(n);
}
