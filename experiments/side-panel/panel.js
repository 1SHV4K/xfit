import { openPublicFrame } from "./experiments/web-renderer/frame-client.mjs";
const publicIds = new Set(["20", "1546621144358391808", "1845442658397049011"]);
const status = document.querySelector("[role=status]");
let current;
document.querySelector("button").onclick = async () => {
  current?.abort();
  const task = new AbortController();
  current = task;
  const id = document.querySelector("select").value;
  const library =
    (await chrome.storage.local.get("phase0.library.v2"))[
      "phase0.library.v2"
    ] ?? [];
  if (task.signal.aborted) return;
  if (
    !publicIds.has(id) ||
    library.some((row) => row.postId === id && row.localOnly)
  ) {
    status.textContent = "Local only";
    return;
  }
  status.textContent = "Waiting for public renderer";
  openPublicFrame(
    document.querySelector("main"),
    "https://renderer.test",
    {
      type: "render",
      requestId: crypto.randomUUID(),
      postId: id,
      theme: "light",
    },
    task.signal,
    (result) => {
      status.textContent = result;
    },
    5000,
  );
};
window.addEventListener("pagehide", () => current?.abort());
