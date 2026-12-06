import { acceptRequest } from "./protocol.mjs";
const parentOrigin = "https://x.com";
let started = false;
window.addEventListener("message", async (event) => {
  if (started || parent === window || !acceptRequest(event, parent)) return;
  started = true;
  const { postId, theme, requestId } = event.data;
  const send = (type, details = {}) =>
    parent.postMessage({ type, requestId, ...details }, parentOrigin);
  try {
    const script = document.createElement("script");
    script.src = "https://platform.twitter.com/widgets.js";
    await new Promise((resolve, reject) => {
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    const main = document.querySelector("main");
    const widget = await twttr.widgets.createTweet(postId, main, {
      theme,
      dnt: true,
      conversation: "none",
      align: "center",
    });
    if (!widget) {
      send("unavailable");
      return;
    }
    let previous = 0;
    const observer = new ResizeObserver(() => {
      const height = Math.ceil(main.getBoundingClientRect().height);
      if (height > 0 && height <= 4096 && height !== previous) {
        previous = height;
        send("rendered", { height });
      }
    });
    observer.observe(main);
    window.addEventListener("pagehide", () => observer.disconnect(), {
      once: true,
    });
  } catch {
    send("error");
  }
});
