# Pi Roam feedback

A session of [Pi Roam](https://pi.dev/roam) that watches what people say about a project. Every hour its agent collects
new posts from X, Discord, Reddit and Hacker News, sorts them into builds, bugs and requests, good and critical opinions, translates
what isn't English, and publishes a page. Once a day it can send a short report to a chat.

This is the setup we run for Pi Roam itself, with our settings moved into a config file. It isn't a plugin: it is a
folder with scripts and an `AGENTS.md`, and a session that works in it.

## How it works

```text
schedule (hourly) ─> agent runs hourly.js in Code Mode
                       │
                       ├─ collect     x.mjs  discord.js  reddit.mjs  hn.mjs   ─> posts/*.json
                       ├─ sort        pending.mjs ─> decision model ─> apply.mjs ─> items.json
                       ├─ translate   translate.mjs ─> subagent without tools
                       ├─ build       build.mjs + template.html ─> page/
                       └─ publish     publish.js ─> your web server's folder, then compares the live page
                       │
                     one line with counts ─> chat ─> handoff to a fresh context
```

**The agent never reads a post.** Strangers write them, and the agent has a shell, so any post could try to give it
orders. The scripts do the work and return only counts and fixed words, errors included. Two models do see the posts,
and neither can do anything with them:

- A decision model picks one label for each post: something built, a bug, a request, a good or a critical opinion, or none of these.
  Nothing else of its answer is used.
- A subagent with no tools at all (`tools: []`) translates. Its answer is matched by post id and shown as plain text.

The page escapes every post and has a Content-Security-Policy that runs only its own script.

**Code does the routine, the agent runs it.** An hourly run is one script call and one line of answer. The agent is
there for the rest: setting it up, changing the page, adding a source, finding out why a run failed.

**Each run ends with a handoff.** The agent hands a few lines (this run's result, what is still open) to a fresh context.
Otherwise every hour would pay for all the hours before it. What has to last is in `AGENTS.md`, which is loaded each time.

**Each post is fetched once.** Each source remembers where it stopped. X charges for every post read.

## Set it up

You need:

- Pi Roam with the [Automation plugin](https://github.com/badlogic/pi-roam-automation) (the schedules), and a machine with
  Node 20.11 or newer, bash and curl.
- A model provider with a decision model (a classifier); we use Radius.
- For each source you want:

| Source | Needs |
| --- | --- |
| Hacker News | nothing: start with this one |
| X | an API key in `x.env` (see `x.env.example`); X charges for each post read |
| Discord | the [Discord plugin](https://github.com/badlogic/pi-roam-discord), its bot in your server |
| Reddit | often a proxy: Reddit answers many servers with 403. `proxy` is an address that fetches the encoded URL appended to it from somewhere Reddit accepts. None is included |

Then clone this repository, start a session in its folder, and write:

> Set this up for my project, as AGENTS.md says. Hand off after every scheduled run.

The agent asks what to watch, writes `config.json`, does a first run with you and makes the schedules. The handoff
sentence matters: an agent only hands off when a person asks for it.

## Settings

`config.example.json` is Pi Roam's own setup with ids left out. Copy it to `config.json`.

| Setting | What it is |
| --- | --- |
| `name`, `what`, `homepage` | your project; `what` completes "`name` is ..." for the decision model |
| `since` | nothing older is collected from Hacker News, Reddit and Discord (X's search goes back 7 days at most) |
| `team` | your own accounts: collected, but not counted or shown among the feedback |
| `sources` | leave one out to switch it off; `where` tells the decision model where the messages come from |
| `sources.hn.titles` | a pattern: under a story whose title matches, every comment is collected |
| `classifier` | the decision model: its provider's id and its name |
| `translator` | the model that translates; leave it out for none |
| `publish` | a folder your web server serves, on the same machine, and its address; leave it out to keep the page in `page/` |
| `report` | the session that gets the daily report, one whose answers go to a chat; leave it out for none |

The labels and their meanings are in `questions.js`, the page's look is in `template.html`.

Expect to tune `questions.js`: our first version called feature requests, how-to questions and news recaps critical, and
fewer than half of its critical labels were right. What helped was giving each of those its own label,
and leaving out critical answers the model is unsure of. Label a few hundred posts yourself and compare.

To correct a label by hand: `node label.mjs <post id> <built|bug|request|good|bad|none>`. Ids of Discord, Reddit and Hacker News
posts start with `d`, `rp` or `rc`, and `h`. To collect one X post the search missed: `node x.mjs --post <id>`.

## Before you publish the page

It shows other people's posts with their names, those from your Discord server too. `template.html` asks search engines
to stay away (`noindex`). `.gitignore` keeps your settings, keys and the collected posts out of git.

## License

MIT
