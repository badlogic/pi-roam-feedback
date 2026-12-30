// Fetches the posts and comments of a subreddit into posts/<time>-reddit.json. Reddit answers many servers 403: `proxy` in
// config.json is then an address that fetches the URL appended to it (encoded) from somewhere Reddit accepts. Gentle:
// one listing a run, a thread only when its comment count changed, a pause between requests. Prints how many posts and
// comments are new.
import { config, posts, read, save } from "./lib.mjs";
const { proxy: PROXY, subreddit: SUBREDDIT } = config.sources.reddit, START = Date.parse(config.since) / 1000, WEEKS_2 = 14 * 86_400;
const state = read("reddit-state.json", { seen: {} });
let asked = 0;
const get = async (path) => {
  if (asked++ > 0) await new Promise((done) => setTimeout(done, 1200));
  const url = "https://www.reddit.com" + path;
  const r = await fetch(PROXY ? PROXY + encodeURIComponent(url) : url, { headers: { "user-agent": "pi-roam-feedback/1.0" }, signal: AbortSignal.timeout(45_000) });
  if (!r.ok) throw new Error("Reddit answered " + r.status);
  return r.json();
};
const known = posts(), found = [];
const gone = (s) => !s || s === "[deleted]" || s === "[removed]";
const keep = (row, prefix, text, refers, before) => {
  const id = "r" + prefix + row.id;
  if (gone(row.author) || text.trim() === "" || known.has(id)) return;
  found.push({
    id, source: "reddit", url: "https://www.reddit.com" + row.permalink, at: new Date(row.created_utc * 1000).toISOString(), author: { name: row.author, username: row.author },
    text, metrics: { like_count: row.score ?? 0 }, media: [], links: text.match(/https?:\/\/[^\s<>()\]]+/g) ?? [], refers, before,
  });
};
const since = Math.max(START, Date.now() / 1000 - WEEKS_2), submissions = [];
for (let after = "", page = 0; page < 5; page++) {
  const { data } = await get("/r/" + SUBREDDIT + "/.json?sort=new&limit=100&raw_json=1" + (after ? "&after=" + after : ""));
  const rows = data.children.filter((c) => c.kind === "t3").map((c) => c.data);
  submissions.push(...rows);
  after = data.after;
  if (!after || rows.every((row) => row.created_utc < since)) break;
}
let failed = 0, hidden = 0;
for (const p of new Map(submissions.map((row) => [row.id, row])).values()) {
  if (p.created_utc < since) continue;
  const link = p.is_self === false && /^https?:/.test(p.url ?? "") ? p.url : "";
  keep(p, "p", [p.title, gone(p.selftext) ? "" : p.selftext, link].filter(Boolean).join("\n\n"), [], []);
  if (failed > 2 || (state.seen[p.id] ?? 0) === p.num_comments) continue;
  let thread;
  try { thread = await get("/r/" + SUBREDDIT + "/comments/" + p.id + "/.json?limit=500&raw_json=1"); } catch { failed++; continue; } // again next run
  const walk = (children, parent) => {
    for (const c of children) {
      if (c.kind === "more") { hidden += c.data.count; continue; }
      const body = gone(c.data.body) ? "" : c.data.body;
      keep(c.data, "c", body, parent ? [{ type: "replied_to", text: parent.slice(0, 600) }] : [], ["Post: " + p.title]);
      if (c.data.replies) walk(c.data.replies.data.children, body);
    }
  };
  walk(thread[1].data.children, "");
  state.seen[p.id] = p.num_comments;
}
if (found.length) save("posts/" + new Date().toISOString().replaceAll(":", "-") + "-reddit.json", { posts: found });
save("reddit-state.json", { seen: state.seen });
console.log(JSON.stringify({ new: found.length, requests: asked, failed, hidden }));
