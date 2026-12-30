// Prints the report of the last 24 hours for a chat: counts, handles and links only, never a post's text.
import { config, posts, items, shown, SOURCES } from "./lib.mjs";
const all = posts(), sorted = items(), since = Date.now() - 86_400_000;
const rows = shown(all, sorted, since).map(({ kind, p }) => ({ id: p.id, kind, on: p.source ?? "x", at: p.at, url: p.url, by: p.author.username, likes: p.metrics.like_count }));
// Names are strangers' text: only letters, digits, dots, dashes and underscores of them go out.
const label = (x) => (x.by.replace(/[^\p{L}\p{N}_.-]/gu, "").slice(0, 24) || "someone").replaceAll("_", "\\_");
const of = (on, ...kinds) => rows.filter((x) => x.on === on && kinds.includes(x.kind)).sort((a, b) => b.likes - a.likes || b.at.localeCompare(a.at));
const count = (n, one, many) => n + " " + (n === 1 ? one : many);
const counts = (on) => count(of(on, "built").length, "build", "builds") + ", " + count(of(on, "bug", "request").length, "bug/request", "bugs/requests") + ", " + count(of(on, "good").length, "good opinion", "good opinions") + ", " + count(of(on, "bad").length, "critical one", "critical ones");
const line = (name, on, k, n) => { const l = of(on, ...k).slice(0, n); return l.length ? name + ": " + l.map((x) => "[" + label(x) + "](<" + x.url + ">)").join(", ") : ""; };
/** The report with at most `n` links a line: a Discord message holds 2000 characters. */
const text = (n) => [
  "**What people said about " + config.name + ", last 24 hours**", "",
  ...Object.entries(SOURCES).filter(([on]) => rows.some((x) => x.on === on)).flatMap(([on, name]) => ["**" + name + ":** " + counts(on), line("Builds", on, ["built"], n), line("Bugs/requests", on, ["bug", "request"], n), ""]),
  config.publish ? "Dashboard: " + config.publish.url : "",
].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
console.log([4, 3, 2, 1, 0].map(text).find((t) => t.length <= 1800));
