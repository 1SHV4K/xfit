import { forgetReturn } from "../../storage/category-return";
import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { diagnostic } from "./diagnostics";
import { isHistoryPage, isBookmarksPage } from "./routes";
export function observeRoute(
  ctx: ContentScriptContext,
  enter: (url: URL) => () => void,
) {
  let stop: (() => void) | undefined;
  function navigate(url: URL) {
    stop?.();
    stop = undefined;
    if (!isBookmarksPage(url) && !isHistoryPage(url)) {
      forgetReturn();
      diagnostic("Route", { context: "other" });
      return;
    }
    diagnostic("Route", { pathname: url.pathname });
    stop = enter(url);
  }
  ctx.addEventListener(window, "wxt:locationchange", ({ newUrl }) =>
    navigate(newUrl),
  );
  ctx.onInvalidated(() => stop?.());
  navigate(new URL(location.href));
}
