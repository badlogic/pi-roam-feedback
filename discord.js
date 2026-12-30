// Reads what was written in the Discord channels of config.json since the last run (threads too) into
// posts/<time>-discord.json, in the posts' shape: the body of an async function (tools, dir), run in Code Mode. A plain
// read with the bot's token through the Discord connector: no session is woken, nothing is posted. Returns how many are new.
const json = async (name, otherwise) => { const r = await tools.bash({ command: "cat " + dir + "/" + name + " 2>/dev/null" }); return r.output.trim() ? JSON.parse(r.output) : otherwise; };
const config = await json("config.json"), since = config.since, { channels, team = [] } = config.sources.discord;
const cursors = await json("discord-state.json", {});
const read = async (channel, after) => {
  const messages = [], threads = new Map();
  for (let page = 0; page < 40; page++) {
    const r = await tools.badlogic__discord__connector__read({ channel, after, limit: 100 }).catch(() => { throw new Error("discord read failed"); });
    messages.push(...r.messages);
    for (const t of r.threads) if (!t.private) threads.set(t.thread, t);
    if (!r.next?.after) break;
    after = r.next.after;
  }
  return { messages, threads: [...threads.values()] };
};
const posts = [], next = { ...cursors };
const keep = (messages, channel, thread) => messages.forEach((m, i) => {
  if (m.author.bot) return;
  posts.push({
    id: "d" + m.message, source: "discord", channel, ...(thread ? { thread: thread.thread } : {}), url: m.link, at: new Date(m.at).toISOString(),
    author: { name: m.author.name, username: m.author.name, user: m.author.user, team: team.includes(m.author.user) },
    text: m.text, metrics: { like_count: 0 }, media: [], pictures: m.attachments.length, links: m.text.match(/https?:\/\/[^\s<>()\]]+/g) ?? [],
    refers: m.replyTo ? [{ type: "replied_to", text: m.replyTo.text }] : [],
    before: [...(thread ? ["Thread: " + thread.name] : []), ...messages.slice(Math.max(0, i - 3), i).map((b) => b.author.name + ": " + b.text.slice(0, 200))],
  });
});
for (const [id, name] of Object.entries(channels)) {
  const found = await read(id, cursors[id] ?? since);
  keep(found.messages, name);
  if (found.messages.length) next[id] = found.messages.at(-1).message;
  for (const t of found.threads) {
    if (cursors[t.thread] === undefined && Date.parse(t.lastMessageAt) < Date.parse(since)) continue;
    const inside = await read(t.thread, cursors[t.thread] ?? since);
    keep(inside.messages, name, t);
    if (inside.messages.length) next[t.thread] = inside.messages.at(-1).message;
  }
}
if (posts.length) await tools.write({ path: dir + "/posts/" + new Date().toISOString().replaceAll(":", "-") + "-discord.json", content: JSON.stringify({ posts }) });
await tools.write({ path: dir + "/discord-state.json", content: JSON.stringify(next) });
return { new: posts.length };
