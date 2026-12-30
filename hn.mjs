// Fetches what Hacker News says about it into posts/<time>-hn.json, through its open search API (hn.algolia.com):
// every story about it with its whole comment tree, and comments elsewhere that name it. Only posts not saved yet are
// kept; trees are read again while their story is younger than two weeks. Prints how many are new.
import { config, posts, save } from "./lib.mjs";
const API = "https://hn.algolia.com/api/v1", SINCE = Date.parse(config.since) / 1000, WEEKS_2 = 14 * 86_400;
const { query, titles } = config.sources.hn, TITLES = new RegExp(titles, "i");
const get = async (path, params = {}) => {
  const r = await fetch(API + path + "?" + new URLSearchParams(params), { headers: { "user-agent": "pi-roam-feedback/1.0" }, signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error("Hacker News answered " + r.status);
  return r.json();
};
const search = async (tags) => {
  const hits = [];
  for (let page = 0; page < 10; page++) {
    const r = await get("/search_by_date", { query, tags, advancedSyntax: "true", hitsPerPage: "100", page: String(page), numericFilters: "created_at_i>" + SINCE });
    hits.push(...r.hits);
    if (page + 1 >= r.nbPages) break;
  }
  return hits;
};
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** A comment's HTML as text: paragraphs kept, links as their address. */
const plain = (html) => (html ?? "").replace(/<a\s[^>]*href="([^"]*)"[^>]*>[\s\S]*?<\/a>/g, "$1").replace(/<p>/g, "\n\n").replace(/<br\s*\/?>/g, "\n").replace(/<[^>]*>/g, "")
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&(\w+);/g, (all, n) => NAMED[n] ?? all).trim();
const known = posts(), found = new Map();
const keep = (id, at, author, text, { title, parent, likes = 0 }) => {
  if (!author || text === "" || known.has("h" + id)) return;
  found.set("h" + id, {
    id: "h" + id, source: "hn", url: "https://news.ycombinator.com/item?id=" + id, at: new Date(at * 1000).toISOString(), author: { name: author, username: author },
    text, metrics: { like_count: likes }, media: [], links: text.match(/https?:\/\/[^\s<>()\]]+/g) ?? [],
    refers: parent ? [{ type: "replied_to", text: parent.slice(0, 600) }] : [], before: title ? ["Story: " + title] : [],
  });
};
const stories = await search("story"), comments = await search("comment");
const about = new Map(stories.map((s) => [s.story_id ?? Number(s.objectID), s.created_at_i]));
for (const c of comments) if (TITLES.test(c.story_title ?? "")) about.set(c.story_id, about.get(c.story_id) ?? c.created_at_i);
for (const [id, at] of about) {
  if (Date.now() / 1000 - at > WEEKS_2) continue;
  const story = await get("/items/" + id), title = story.title ?? "";
  keep(id, story.created_at_i, story.author, [title, plain(story.text), story.url].filter(Boolean).join("\n\n"), { likes: story.points ?? 0 });
  const walk = (node, parent) => { for (const c of node.children ?? []) { const text = plain(c.text); keep(c.id, c.created_at_i, c.author, text, { title, parent }); walk(c, text); } };
  walk(story, "");
}
for (const c of comments) if (!about.has(c.story_id)) keep(c.objectID, c.created_at_i, c.author, plain(c.comment_text), { title: c.story_title });
if (found.size) save("posts/" + new Date().toISOString().replaceAll(":", "-") + "-hn.json", { posts: [...found.values()] });
console.log(JSON.stringify({ new: found.size }));
