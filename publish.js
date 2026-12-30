// Copies the built page to a folder a web server serves (`publish` in config.json) when it changed, or when the last copy
// did not finish; without `publish` the page stays in page/. It is the body of an async function (tools, dir, changed), run in Code Mode by hourly.js, or alone after
// a change to the page. Each file is put in place at once, then the live page is compared with the built one. Like hourly.js
// it never returns or throws a post's text.
const step = async (name, command) => {
  const r = await tools.bash({ command: "cd " + dir + " && " + command, timeout: 120 });
  if (r.exitCode) throw new Error(name + " failed");
  return r.output;
};
const { publish } = JSON.parse(await step("read", "cat config.json"));
if (!publish) return { url: dir + "/page/index.html", published: false };
const { url, folder } = publish;
if (!changed && (await step("read", "test -e unpublished && echo yes || echo no")).trim() !== "yes") return { url, published: false };
await step("mark", "touch unpublished && mkdir -p " + folder);
for (const name of ["everything.js", "index.html"]) {
  await step("publish", "install -m 644 page/" + name + " " + folder + "/." + name + ".new && mv " + folder + "/." + name + ".new " + folder + "/" + name);
  await step("live check", "set -o pipefail; curl -sSf --compressed -m 60 " + url + (name === "index.html" ? "" : name) + " 2>/dev/null | cmp -s - page/" + name);
}
await step("mark", "rm unpublished");
return { url, published: true };
