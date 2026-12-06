// This ordinary webpage deliberately has no extension or parent messaging API.
const samples = {
  text: "https://twitter.com/jack/status/20",
  image: "https://twitter.com/NASA/status/1546621144358391808",
  video: "https://twitter.com/SpaceX/status/1845442658397049011",
};
const args = new URLSearchParams(location.search);
const permalink = samples[args.get("post") ?? "text"];
const theme = args.get("theme") === "dark" ? "dark" : "light";
const container = document.getElementById("post");
const status = document.querySelector("[role=status]");
document.documentElement.dataset.theme = theme;
let finished = false;
function report(message) {
  if (finished) return;
  finished = true;
  status.textContent = message;
}
if (!Object.hasOwn(samples, args.get("post") ?? "text")) {
  report("Unknown test post");
} else {
  const script = document.createElement("script");
  script.src = "https://platform.twitter.com/widgets.js";
  const timer = setTimeout(() => report("Widget timed out"), 20000);
  script.onerror = () => {
    clearTimeout(timer);
    report("Widget script unavailable");
  };
  script.onload = async () => {
    try {
      if (args.get("method") === "markup") {
        const quote = document.createElement("blockquote");
        quote.className = "twitter-tweet";
        quote.dataset.theme = theme;
        quote.dataset.dnt = "true";
        const link = document.createElement("a");
        link.href = permalink;
        link.textContent = "Public post";
        quote.append(link);
        container.append(quote);
        await twttr.widgets.load(container);
        report("Markup initialization returned");
      } else {
        const widget = await twttr.widgets.createTweet(
          permalink.split("/").pop(),
          container,
          {
            theme,
            dnt: true,
            conversation: "none",
            width: Math.min(550, container.clientWidth),
          },
        );
        report(widget ? "Factory returned a widget" : "Widget unavailable");
      }
    } catch {
      report("Widget initialization failed");
    } finally {
      clearTimeout(timer);
    }
  };
  document.head.append(script);
}
