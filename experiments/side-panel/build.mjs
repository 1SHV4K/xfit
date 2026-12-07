// A separate unpacked build keeps the sidePanel permission out of production.
import { cp, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
const base = "apps/extension/.output/chrome-mv3";
const output = base + "-panel-test";
await cp(base, output, { recursive: true });
const manifest = JSON.parse(await readFile(output + "/manifest.json"));
manifest.name += " · panel experiment";
manifest.permissions.push("sidePanel");
manifest.side_panel = { default_path: "panel.html" };
manifest.content_security_policy = {
  extension_pages:
    "script-src 'self'; object-src 'none'; frame-src https://renderer.test",
};
manifest.content_scripts.push({
  matches: ["https://x.com/i/history"],
  js: ["panel-button.js"],
});
const files = ["panel.html", "panel.js", "panel-button.js", "panel-worker.js"];
for (const f of files)
  await copyFile("experiments/side-panel/" + f, output + "/" + f);
await mkdir(output + "/experiments/web-renderer", { recursive: true });
await copyFile(
  "experiments/web-renderer/frame-client.mjs",
  output + "/experiments/web-renderer/frame-client.mjs",
);
await mkdir(output + "/apps/embed-renderer", { recursive: true });
await copyFile(
  "apps/embed-renderer/protocol.mjs",
  output + "/apps/embed-renderer/protocol.mjs",
);
await writeFile(
  output + "/panel-background.js",
  'importScripts("background.js","panel-worker.js");',
);
manifest.background.service_worker = "panel-background.js";
await writeFile(output + "/manifest.json", JSON.stringify(manifest));
