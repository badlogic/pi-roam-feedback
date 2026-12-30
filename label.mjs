// Sets what a collected post is sorted as, by hand: node label.mjs <id> <built|bug|request|good|bad|none>. Never prints its text.
import { posts, items, save, byTeam, KINDS } from "./lib.mjs";
const [id, kind] = process.argv.slice(2), p = posts().get(id), done = items();
if (!p || !KINDS.includes(kind)) throw new Error(p ? "unknown kind" : "that post is not collected");
const before = done[id]?.kind ?? "unsorted";
done[id] = { ...done[id], kind };
save("items.json", done);
console.log(JSON.stringify({ before, now: kind, at: p.at, lang: p.lang, source: p.source ?? "x", byTeam: byTeam(p), media: p.media.map((m) => m.type), textLength: p.text.length }));
