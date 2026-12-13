import { acceptEmbedRequest } from "./protocol.mjs";

const parentOrigin = "https://x.com";
let started = false;

window.addEventListener("message", async (event) => {
  if (started || window.parent === window || !acceptEmbedRequest(event, window.parent)) {
    return;
  }
  started = true;
  const { postId, theme, requestId } = event.data;
  const send = (type, extra = {}) =>
    window.parent.postMessage({ type, requestId, ...extra }, parentOrigin);
  try {
    const script = document.createElement("script");
    script.referrerPolicy = "no-referrer";
    script.src = "https://platform.twitter.com/widgets.js";
    await new Promise((resolve, reject) => {
      script.onload = () => {
        if (typeof window.twttr?.ready !== "function") {
          reject(new Error("Widget library unavailable"));
          return;
        }
        window.twttr.ready(resolve);
      };
      script.onerror = reject;
      document.head.append(script);
    });
    const main = document.getElementById("post");
    const widget = await window.twttr.widgets.createTweet(postId, main, {
      theme,
      dnt: true,
      conversation: "none",
      align: "center",
      width: Math.min(550, Math.max(260, window.innerWidth)),
    });
    if (!widget || !main.contains(widget)) {
      send("unavailable");
      return;
    }
    let lastHeight = 0;
    const emitHeight = () => {
      const height = Math.ceil(main.getBoundingClientRect().height);
      if (height > 0 && height <= 4096 && height !== lastHeight) {
        lastHeight = height;
        send("rendered", { height });
      }
    };
    const observer = new ResizeObserver(emitHeight);
    observer.observe(main);
    emitHeight();
    window.addEventListener("pagehide", () => observer.disconnect(), { once: true });
  } catch {
    send("error");
  }
});
