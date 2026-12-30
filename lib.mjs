// The saved posts and what each was sorted as.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { join } from "node:path";
export const dir = import.meta.dirname;
export const read = (name, otherwise) => existsSync(join(dir, name)) ? JSON.parse(readFileSync(join(dir, name), "utf8")) : otherwise;
export const save = (name, value) => { writeFileSync(join(dir, name + ".tmp"), JSON.stringify(value, null, 1)); renameSync(join(dir, name + ".tmp"), join(dir, name)); };
/** What is watched, and how (config.example.json). */
export const config = read("config.json");
if (!config) throw new Error("no config.json: copy config.example.json");
/** Where posts come from, in the order the page names them. */
export const SOURCES = { x: "X", discord: "Discord", reddit: "Reddit", hn: "Hacker News" };
export const sourceOf = (p) => p.source ?? "x";
/** The makers, by their names on X, Hacker News and Reddit: their posts are not shown. */
const TEAM = new Set((config.team ?? []).map((n) => n.toLowerCase()));
export const KINDS = ["built", "bug", "request", "good", "bad", "none"];
export function posts() {
  const all = new Map();
  mkdirSync(join(dir, "posts"), { recursive: true });
  for (const f of readdirSync(join(dir, "posts")).filter((f) => f.endsWith(".json")).sort()) for (const p of read("posts/" + f).posts) all.set(p.id, p);
  return all;
}
/** id -> { kind, title, en } */
export const items = () => read("items.json", {});
const entities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
/** A post's text as people see it: X's own short links dropped (links are kept apart). */
export const clean = (s) => (s ?? "").replace(/&(amp|lt|gt|quot|#39);/g, (e) => entities[e]).replace(/https:\/\/t\.co\/\w+/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
/** Whether a post is by the makers. */
export const byTeam = (p) => p.author.team === true || (p.source !== "discord" && TEAM.has(p.author.username.toLowerCase()));
export const outside = (p) => [...new Set(p.links)].filter((l) => /^https?:/.test(l) && !/^https?:\/\/(www\.)?(x|twitter)\.com\//.test(l));

/** The first `n` characters, whole ones only: the model's API refuses half an emoji. */
const cut = (s, n) => s.slice(0, n).toWellFormed();
/** A post as the decision model gets it. */
export const forModel = (p) => ({ id: p.id, from: sourceOf(p), post: { ...(p.before ? { before: p.before.map((b) => b.toWellFormed()) } : {}), text: cut(clean(p.text), 1500), media: p.media.map((m) => m.type), links: outside(p).slice(0, 3), about: p.refers.map((r) => r.type + ": " + cut(clean(r.text), 250)) } });

/** The sorted posts since `since` as they are shown and counted, the newest first: `{ kind, p }`, repeats left out. */
export function shown(all, sorted, since) {
  const seen = new Set(), drop = new Set(), last = new Map(), threads = new Set();
  const rows = Object.entries(sorted).filter(([, x]) => x.kind !== "none").map(([id, x]) => ({ kind: x.kind, en: x.en ?? "", p: all.get(id) }))
    .filter(({ p }) => p && Date.parse(p.at) > since).sort((a, b) => b.p.at.localeCompare(a.p.at) || b.p.id.localeCompare(a.p.id))
    .filter(({ p }) => { const key = p.author.username + clean(p.text).toLowerCase().slice(0, 80); return !seen.has(key) && seen.add(key); });
  // Discord is a conversation: a thread's bug counts once (its first), and one person's messages of a kind within half an
  // hour are one, its longest.
  for (const r of rows.filter((r) => r.p.source === "discord").reverse()) {
    if (r.kind === "bug" && r.p.thread) { if (threads.has(r.p.thread)) { drop.add(r); continue; } threads.add(r.p.thread); }
    const key = r.p.author.user + r.p.channel + (r.p.thread ?? "") + r.kind, before = last.get(key);
    if (before && Date.parse(r.p.at) - Date.parse(before.p.at) < 30 * 60_000) {
      if (r.p.text.length <= before.p.text.length) { drop.add(r); continue; }
      drop.add(before);
    }
    last.set(key, r);
  }
  return rows.filter((r) => !drop.has(r));
}
