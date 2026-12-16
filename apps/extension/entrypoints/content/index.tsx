import { watchBookmarks } from "../../src/integration/x/native-bookmark";
import { showNativePicker } from "../../src/components/popup/NativePicker";
import { diagnostic } from "../../src/integration/x/diagnostics";
import { applyShadowStyles } from "../../src/integration/x/theme-adapter";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { browser } from "wxt/browser";
import { BookmarkPage } from "../../src/components/BookmarkPage";
import { observeRoute } from "../../src/integration/x/route-observer";
import { trackPage } from "../../src/integration/x/ui-lifecycle";
import css from "./style.css?inline";

export default defineContentScript({
  matches: ["https://x.com/*"],
  main(ctx) {
    diagnostic("Content script initialized");
    watchBookmarks(ctx, save => showNativePicker(save, css));
    observeRoute(ctx, (url) =>
      trackPage(url, (host, initialCategory, remember) => {
        const shadow = host.attachShadow({ mode: "open" });
        applyShadowStyles(shadow, css);
        const container = document.createElement("div");
        shadow.append(container);
        const root = createRoot(container, {
          onUncaughtError: () =>
            diagnostic("Runtime error", { stage: "React render" }),
        });
        return {
          render: (feed, rowsOnly) =>
            flushSync(() =>
              root.render(
                <BookmarkPage
                  feed={feed}
                  rowsOnly={rowsOnly}
                  initialCategory={initialCategory}
                  remember={remember}
                />,
              ),
            ),
          dispose: () => root.unmount(),
        };
      }),
    );
    browser.runtime
      .sendMessage({ type: "PING" })
      .then((reply) => {
        if (reply !== "PONG") throw new Error("Unexpected PING response");
        console.debug("[X Bookmark Manager] PONG");
      })
      .catch((e) => console.error("[X Bookmark Manager] PING failed", e));
  },
});
