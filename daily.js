// The daily report: the body of an async function (tools, dir), run in Code Mode. Only counts, handles and links go out.
// It goes to the session `report` in config.json names, whose answers a bot posts to a channel (pi-roam-discord does so).
const { name, report: to } = JSON.parse((await tools.bash({ command: "cat " + dir + "/config.json" })).output);
if (!to) return { sent: false, why: "config.json names no report session" };
const r = await tools.bash({ command: "cd " + dir + " && node report.mjs", timeout: 60 });
if (r.exitCode) return { sent: false, why: "report.mjs failed" };
const report = r.output.trim();
if (report.length > 1900) return { sent: false, why: "the report is too long for one Discord message" };
const message = "The daily report of what people say about " + name + ". Your final answer is posted there. Answer with exactly the text between the lines, word for word, and nothing else; send no reply to this session.\n---\n" + report + "\n---";
await tools.pi__agent_to_agent__messages__send({ session: to.session, message });
return { sent: true };
