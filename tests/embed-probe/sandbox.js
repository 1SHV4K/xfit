// This file runs only in the opaque, API-isolated sandbox in the probe build.
const args = new URLSearchParams(location.hash.slice(1));
const id = args.get("id");
const token = args.get("token");
const theme = args.get("theme");
const origin = args.get("parent");
if (
  /^[1-9]\d{0,19}$/.test(id) &&
  /^[a-f0-9-]{36}$/.test(token) &&
  ["dark", "light"].includes(theme) &&
  [new URL(location.href).origin, "https://x.com"].includes(origin)
) {
  const status = (result) =>
    parent.postMessage({ type: "bookmark-embed", token, result }, origin);
  const script = document.createElement("script");
  script.src = "https://platform.twitter.com/widgets.js";
  script.onerror = () => status("script-error");
  script.onload = async () => {
    try {
      const container = document.getElementById("post");
      if (args.get("markup") === "1") {
        const quote = document.createElement("blockquote");
        quote.className = "twitter-tweet";
        quote.dataset.theme = theme;
        quote.dataset.dnt = "true";
        const link = document.createElement("a");
        link.href = "https://twitter.com/i/web/status/" + id;
        quote.append(link);
        container.append(quote);
        await window.twttr.widgets.load(container);
      } else {
        const result = await window.twttr.widgets.createTweet(id, container, {
          theme,
          dnt: true,
          width: Math.min(550, innerWidth),
          conversation: "none",
        });
        if (!result) {
          status("widget-unavailable");
          return;
        }
      }
      status("widget-initialized");
    } catch {
      status("widget-error");
    }
  };
  document.head.append(script);
}
