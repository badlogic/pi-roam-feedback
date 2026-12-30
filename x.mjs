// Fetches new posts matching the query of config.json from X's recent search (last 7 days at most) into posts/<time>-x.json.
// Credentials in x.env: X_BEARER_TOKEN, or X_API_KEY and X_API_SECRET. x-state.json holds the newest post id seen: X
// charges for every post read, so none is read twice. Prints how many are new.
// --post <post id>: that one post, whatever it says; leaves x-state.json alone.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { config, dir } from "./lib.mjs";

const QUERY = config.sources.x.query;
const one = process.argv.includes("--post") ? process.argv[process.argv.indexOf("--post") + 1] : undefined;
if (process.argv.includes("--post") && !/^\d+$/.test(one ?? "")) throw new Error("--post needs a post id");
const MAX_PAGES = 30; // 100 posts each: a bound on what one run can cost, far above an hour's posts (truncated says it was hit)
const API = "https://api.x.com";

const env = {};
for (const line of readFileSync(join(dir, "x.env"), "utf8").split("\n")) {
  const m = line.match(/^\s*(X_\w+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
}

async function request(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  const body = await res.text();
  if (!res.ok) throw new Error(`X answered ${res.status}: ${body.slice(0, 600)}`);
  return JSON.parse(body);
}

async function bearer() {
  if (env.X_BEARER_TOKEN) return env.X_BEARER_TOKEN;
  if (!env.X_API_KEY || !env.X_API_SECRET) throw new Error("x.env needs X_BEARER_TOKEN, or X_API_KEY and X_API_SECRET");
  const basic = Buffer.from(encodeURIComponent(env.X_API_KEY) + ":" + encodeURIComponent(env.X_API_SECRET)).toString("base64");
  const answer = await request(API + "/oauth2/token", {
    method: "POST",
    headers: { authorization: "Basic " + basic, "content-type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: "grant_type=client_credentials",
  });
  return answer.access_token;
}

// The best mp4 up to about 720p.
const mp4 = (m) => {
  const all = (m.variants ?? []).filter((v) => v.content_type === "video/mp4").sort((a, b) => (a.bit_rate ?? 0) - (b.bit_rate ?? 0));
  return (all.filter((v) => (v.bit_rate ?? 0) <= 2_600_000).pop() ?? all[0])?.url;
};

const statePath = join(dir, "x-state.json");
const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : {};
// X refuses a since_id older than its 7 day window: start afresh then.
// A post id holds its time: milliseconds since 1288834974657, above the low 22 bits.
const postedAt = (id) => Number(BigInt(id) >> 22n) + 1288834974657;
const fresh = state.sinceId && Date.now() - postedAt(state.sinceId) < 6.5 * 86_400_000;
const token = await bearer();
const posts = [];
let next, newest;
let truncated = false;
for (let page = 0; page < MAX_PAGES; page++) {
  const params = new URLSearchParams({
    query: QUERY,
    max_results: "100",
    "tweet.fields": "created_at,public_metrics,entities,attachments,note_tweet,conversation_id,referenced_tweets,lang",
    expansions: "author_id,attachments.media_keys,referenced_tweets.id",
    "user.fields": "name,username,public_metrics",
    "media.fields": "type,url,preview_image_url,alt_text,variants",
  });
  if (one) { params.delete("query"); params.delete("max_results"); params.set("ids", one); }
  else if (fresh) params.set("since_id", state.sinceId);
  if (next) params.set("next_token", next);
  const answer = await request(API + (one ? "/2/tweets?" : "/2/tweets/search/recent?") + params, { headers: { authorization: "Bearer " + token } });
  newest ??= answer.meta?.newest_id;
  const users = new Map((answer.includes?.users ?? []).map((u) => [u.id, u]));
  const media = new Map((answer.includes?.media ?? []).map((m) => [m.media_key, m]));
  const others = new Map((answer.includes?.tweets ?? []).map((t) => [t.id, t]));
  for (const t of answer.data ?? []) {
    const user = users.get(t.author_id);
    posts.push({
      id: t.id,
      url: `https://x.com/${user?.username ?? "i"}/status/${t.id}`,
      author: user && { name: user.name, username: user.username, followers: user.public_metrics?.followers_count },
      at: t.created_at,
      lang: t.lang,
      text: t.note_tweet?.text ?? t.text,
      metrics: t.public_metrics,
      conversation: t.conversation_id,
      links: [...(t.entities?.urls ?? []), ...(t.note_tweet?.entities?.urls ?? [])].map((u) => u.expanded_url),
      media: (t.attachments?.media_keys ?? []).map((k) => media.get(k)).filter(Boolean)
        .map((m) => ({ type: m.type, image: m.url ?? m.preview_image_url, video: mp4(m), alt: m.alt_text })),
      refers: (t.referenced_tweets ?? []).map((r) => ({ type: r.type, id: r.id, text: others.get(r.id)?.note_tweet?.text ?? others.get(r.id)?.text })),
    });
  }
  next = answer.meta?.next_token;
  if (!next) break;
  truncated = page === MAX_PAGES - 1;
}

if (one && !posts.length) throw new Error("X has no such post, or doesn't show it");
if (posts.length) {
  mkdirSync(join(dir, "posts"), { recursive: true });
  writeFileSync(join(dir, "posts", new Date().toISOString().replaceAll(":", "-") + "-x.json"), JSON.stringify({ posts }, null, 1));
}
if (newest && !one) {
  writeFileSync(statePath + ".tmp", JSON.stringify({ sinceId: newest }));
  renameSync(statePath + ".tmp", statePath);
}
console.log(JSON.stringify({ new: posts.length, truncated }));
