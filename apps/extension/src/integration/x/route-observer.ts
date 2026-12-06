import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { isBookmarksPage } from "./routes";
export function observeRoute(
  ctx: ContentScriptContext,
  enter: () => () => void,
) {
  let stop: (() => void) | undefined;
  function navigate(url: URL) {
    stop?.();
    stop = undefined;
    if (!isBookmarksPage(url)) return;
    stop = enter();
  }
  ctx.addEventListener(window, "wxt:locationchange", ({ newUrl }) =>
    navigate(newUrl),
  );
  ctx.onInvalidated(() => stop?.());
  navigate(new URL(location.href));
}
