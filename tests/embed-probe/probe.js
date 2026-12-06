const args = new URLSearchParams(location.hash.slice(1));
const frame = document.createElement("iframe");
const token = crypto.randomUUID();
args.set("token", token);
args.set("parent", location.origin);
frame.title = "X public post";
frame.width = "100%";
frame.height = "670";
frame.sandbox = "allow-scripts";
frame.referrerPolicy = "no-referrer";
frame.src = "sandbox.html#" + args;
window.addEventListener("message", (event) => {
  const msg = event.data;
  if (
    event.source === frame.contentWindow &&
    event.origin === "null" &&
    msg?.type === "bookmark-embed" &&
    msg.token === token &&
    Object.keys(msg).length === 3 &&
    [
      "widget-initialized",
      "widget-unavailable",
      "widget-error",
      "script-error",
    ].includes(msg.result)
  )
    document.documentElement.dataset.result = msg.result;
});
document.querySelector("main").append(frame);
