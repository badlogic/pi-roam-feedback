// Builds page/index.html from the sorted posts of the last 30 days, and page/everything.js, all of them for the Everything
// list, which the page loads when it is opened. Prints counts and whether a file changed.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { config, posts, items, dir, SOURCES, byTeam, clean, outside, shown, sourceOf } from "./lib.mjs";
const all = posts(), sorted = items();
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const link = (u) => { try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? esc(x.href) : ""; } catch { return ""; } };
const media = (u) => { try { const x = new URL(u); return x.protocol === "https:" && x.hostname.endsWith(".twimg.com") ? esc(x.href) : ""; } catch { return ""; } };
const rows = shown(all, sorted, Date.now() - 30 * 86_400_000);
const short = (u) => { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname.replace(/\/$/, "")).slice(0, 48); };

/** A text, its rest behind "Show all" when long. */
function folded(text) {
  if (text.length <= 420) return esc(text);
  return "<details><summary>" + esc(text.slice(0, 360).replace(/\s+\S*$/, "")) + '… <span class="more">Show all</span></summary>' + esc(text) + "</details>";
}
function card({ kind, en, p }) {
  const m = p.media[0];
  let shot = "";
  if (m && media(m.image)) shot = m.video && media(m.video)
    ? '<video controls playsinline preload="none" poster="' + media(m.image) + '" src="' + media(m.video) + '"></video>'
    : '<a class="shot" href="' + link(p.url) + '"><img loading="lazy" src="' + media(m.image) + '" alt="' + esc(m.alt || "Picture in the post by @" + p.author.username) + '"></a>';
  const original = clean(p.text), english = clean(en);
  const body = english === "" ? folded(original)
    : folded(english) + '<details class="original"><summary><span class="more">Translated, show original</span></summary>' + esc(original) + "</details>";
  const links = outside(p).slice(0, 3).map((u) => link(u) && '<a rel="nofollow ugc" href="' + link(u) + '">' + esc(short(u)) + "</a>").filter(Boolean).join(" ");
  const tone = kind === "good" ? '<span class="tone good">Good</span>' : kind === "bad" ? '<span class="tone bad">Critical</span>' : kind === "bug" ? '<span class="tone">Bug</span>' : kind === "request" ? '<span class="tone">Request</span>' : "";
  const source = sourceOf(p), profile = { x: "https://x.com/", reddit: "https://www.reddit.com/user/", hn: "https://news.ycombinator.com/user?id=" }[source];
  const name = source === "x" ? "@" + p.author.username : p.author.name;
  const who = (profile ? '<a href="' + profile + encodeURIComponent(p.author.username) + '">' + esc(name) + "</a>" : "<span>" + esc(name) + "</span>")
    + ' <span class="where">' + SOURCES[source] + (p.channel ? " #" + esc(p.channel) : "") + "</span>";
  return '<article data-kind="' + kind + '" data-source="' + source + '">' + shot + '<div class="body"><p class="by">' + tone + who
    + ' <a class="when" href="' + link(p.url) + '"><time datetime="' + esc(p.at) + '">' + esc(p.at.slice(0, 16).replace("T", " ")) + '</time></a></p><div class="text" dir="auto">' + body + "</div>" + (links || p.pictures ? '<p class="links">' + links + (p.pictures ? ' <a href="' + link(p.url) + '">' + (p.pictures === 1 ? "Attachment" : p.pictures + " attachments") + " on Discord</a>" : "") + "</p>" : "") + "</div></article>";
}
const day = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
function list(kinds) {
  let last = "", out = "";
  for (const r of rows.filter((r) => kinds.includes(r.kind))) {
    const d = r.p.at.slice(0, 10);
    if (d !== last) { out += "<h3>" + day(d) + "</h3>"; last = d; }
    out += card(r);
  }
  return out || '<p class="empty">Nothing here yet.</p>';
}
const n = (...kinds) => rows.filter((r) => kinds.includes(r.kind)).length;
const onPage = new Set(rows.map((r) => r.p.id));
const everything = [...all.values()].filter((p) => p.author && sorted[p.id] && Date.parse(p.at) > Date.now() - 30 * 86_400_000)
  .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id)).map((p) => ({
    kind: byTeam(p) ? "team" : onPage.has(p.id) || sorted[p.id].kind === "none" ? sorted[p.id].kind : "repeat",
    source: sourceOf(p), who: p.author.username, ...(p.channel ? { channel: p.channel } : {}), at: p.at, url: p.url, text: clean(p.text), en: clean(sorted[p.id].en ?? ""),
  }));
const data = "window.EVERYTHING = " + JSON.stringify(everything).replace(/[<\u2028\u2029]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + ";\n";
// How many of each kind come from each source, for the counts beside the toggles.
const counts = {};
const count = (kind, source) => { (counts[kind] ??= {})[source] = (counts[kind][source] ?? 0) + 1; };
for (const r of rows) count(r.kind, sourceOf(r.p));
for (const e of everything) { count("everything", e.source); if (e.kind === "none") count("none", e.source); }
const toggles = Object.entries(SOURCES).filter(([s]) => counts.everything?.[s]).map(([s, name]) => '<label><input type="checkbox" checked data-source="' + s + '"> ' + name + "</label>").join("");
const watched = Object.entries(SOURCES).filter(([s]) => config.sources[s]).map(([, name]) => name);
const values = {
  name: esc(config.name), homepage: link(config.homepage), sources: new Intl.ListFormat("en-GB").format(watched), toggles, counts: JSON.stringify(counts), latest: rows.length ? ' Latest: <time datetime="' + esc(rows[0].p.at) + '">' + esc(rows[0].p.at) + "</time>." : "",
  built: list(["built"]), bugs: list(["bug", "request"]), opinions: list(["good", "bad"]),
  nBuilt: n("built"), nBugs: n("bug", "request"), nBug: n("bug"), nRequest: n("request"), nOpinions: n("good", "bad"), nGood: n("good"), nBad: n("bad"),
  nEverything: everything.length, nLeftOut: everything.filter((e) => e.kind === "none").length,
};
// All at once, so that braces in a post are never filled in.
const filled = readFileSync(join(dir, "template.html"), "utf8").replace(/\{\{(\w+)\}\}/g, (all, key) => values[key] ?? all);
// Posts are escaped, so the page has one script element, the template's.
const scripts = [...filled.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1) throw new Error("expected one script in the page");
const html = filled.replace("{{scriptHash}}", () => "sha256-" + createHash("sha256").update(scripts[0][1]).digest("base64"));
mkdirSync(join(dir, "page"), { recursive: true });
let changed = false;
for (const [name, text] of [["index.html", html], ["everything.js", data]]) {
  const file = join(dir, "page", name);
  if (existsSync(file) && readFileSync(file, "utf8") === text) continue;
  writeFileSync(file, text);
  changed = true;
}
console.log(JSON.stringify({ changed, everything: everything.length, built: n("built"), bugs: n("bug", "request"), good: n("good"), bad: n("bad"), bytes: Buffer.byteLength(html) }));
