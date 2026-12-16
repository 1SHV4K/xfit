import type { ContentScriptContext } from "wxt/utils/content-script-context";
import { accountHint } from "./account-context";
import { primaryPermalink } from "../../rendering/native-post-identity";
import { call } from "../../storage/client";
import { extractPostId, normalizePostUrl } from "../../utils/post-url";
import { isBookmarksPage, isHistoryPage } from "./routes";

const controls = 'button[aria-pressed],button[data-testid="bookmark"],button[data-testid="removeBookmark"]';
const notices = '[data-content] > [data-title], [data-testid="toast"], [role="alert"]';

// X puts the confirmation and the folder action inside one data-title.
// Reading the container as a single string produces "BookmarksAdd to Folder".
function confirmation(notice: Element, removing: boolean) {
  if (notice.closest("article,[role=article],[role=menu],[data-removed=true]")) return false;
  const copy = notice.cloneNode(true) as Element;
  const actions = copy.querySelectorAll("button, [role=button], a");
  const folder = [...actions].some(action =>
    /^add to folder$/i.test((action.getAttribute("aria-label") ?? action.textContent ?? "").trim()));
  actions.forEach(action => action.remove());
  const message = copy.textContent?.trim() ?? "";
  if (removing) return /^removed from (?:your )?bookmarks\b/i.test(message);
  return /^added to (?:your )?bookmarks\b/i.test(message) ||
    (folder && notice.matches("[data-content] > [data-title]"));
}

function saved(button: Element) {
  const test = button.getAttribute("data-testid");
  if (test === "bookmark" || test === "removeBookmark") return test === "removeBookmark";
  const label = button.getAttribute("aria-label") ?? "";
  if (!/(?:^|\. )(?:bookmark|bookmarked|remove bookmark)$/i.test(label)) return;
  const pressed = button.getAttribute("aria-pressed");
  if (pressed === "true" || pressed === "false") return pressed === "true";
}

function own(element: Element, article: HTMLElement) {
  return element.closest("article") === article &&
    !element.parentElement?.closest('blockquote,[data-testid="quoteTweet"],[role="link"]');
}

// The redesigned timeline uses a timestamp id. Detail uses the current page
// link instead. Never take an arbitrary status link from a quote or reply.
function permalink(article: HTMLElement) {
  if (!article.isConnected || article.parentElement?.closest("article")) return;
  const links = [...article.querySelectorAll<HTMLAnchorElement>(
    'a[href*="/status/"][id$="-time"],a[href*="/status/"][aria-current="page"]',
  )].filter(a => own(a,article) && a.origin === location.origin &&
    (a.id.endsWith("-time") || a.pathname === location.pathname));
  if (!links.length) return primaryPermalink(article)?.url;
  if (links.length !== 1) return;
  try { return normalizePostUrl(links[0]!.href); } catch { return; }
}

export type NativeSave = {
  account: string;
  url: string;
  anchor: HTMLElement;
  valid: () => boolean;
  close: () => void;
};

export function watchBookmarks(ctx: ContentScriptContext, show: (save: NativeSave) => () => void) {
  let cancel = () => {};
  // Success toasts have no post ID. If two different posts are toggled in
  // the same direction before confirmation, do not guess which one succeeded.
  let waiting: {before:boolean; url:string; account:string} | undefined;
  ctx.onInvalidated(() => cancel());
  ctx.addEventListener(window, "wxt:locationchange", () => cancel());
  ctx.addEventListener(window, "pagehide", () => cancel());
  ctx.addEventListener(window, "click", (event) => {
    if (!event.isTrusted || event.button !== 0 || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>(controls);
    const initial = button?.closest<HTMLElement>("article");
    if (!initial) return;
    let article: HTMLElement = initial;
    if (!button || !own(button,article)) return;
    const before = saved(button);
    if (before === undefined) return;
    const previous = waiting;
    cancel();
    const url = permalink(article);
    const account = accountHint(document);
    if (!url || !account) return;
    if (previous?.account === account && previous.before === before && previous.url !== url) return;
    waiting = {account,before,url};
    const route = location.href;
    const history = isHistoryPage(new URL(route)) || isBookmarksPage(new URL(route));
    const prior = new Set([...document.querySelectorAll(notices)].filter(n => confirmation(n,before)));
    const fresh = (el: Element) => !prior.has(el) && confirmation(el,before);
    let transitioned = false;
    let confirmed = false;
    let finished = false;
    let opened = false;
    let dispose: (() => void) | undefined;
    let anchor: HTMLElement | undefined;
    const current = () => !finished && location.href === route && accountHint(document) === account;
    const valid = () => current() && !!anchor && article.contains(anchor) &&
      saved(anchor) === true && permalink(article) === url;

    const visibility = new IntersectionObserver(entries => {
      if (entries.some(entry => !entry.isIntersecting)) close();
    });
    const check = () => {
      if (opened) {
        if (!valid()) close();
        return;
      }
      if (!current()) return close();
      if (!article.isConnected) {
        // The clicked row can be replaced as X updates the timeline. Only
        // rebind to a unique article with the same primary permalink.
        const path = new URL(url).pathname;
        const candidates = new Set<HTMLElement>();
        for (const link of document.querySelectorAll(`article a[href="${path}"],article a[href="${url}"]`)) {
          const replacement = link.closest<HTMLElement>("article");
          if (replacement && permalink(replacement) === url) candidates.add(replacement);
        }
        if (candidates.size > 1) return close();
        const [replacement] = candidates;
        if (replacement) article = replacement;
        else if (!(before && history && confirmed)) return;
      }
      if (article.isConnected) {
        if (permalink(article) !== url) return close();
        const buttons = [...article.querySelectorAll<HTMLElement>(controls)]
          .filter(el => own(el,article) && saved(el) !== undefined);
        if (buttons.length !== 1) return;
        anchor = buttons[0]!;
        if (saved(anchor) === before) {
          if (transitioned) close();
          return;
        }
        transitioned = true;
      }
      if (!confirmed) return;
      clearTimeout(timer);
      waiting = undefined;
      if (before) {
        close();
        void call(account, {type:"NATIVE_UNSAVE", postId:extractPostId(url)})
          .catch(() => { /* Keep local records when the library cannot be verified. */ });
      } else if (anchor && valid()) {
        opened = true;
        visibility.observe(anchor);
        dispose = show({account, url, anchor, valid, close});
      }
    }
    // The pressed state is optimistic. Require a new X success notification
    // as well. A menu, a click alone or a rolled-back state cannot commit.
    const observer = new MutationObserver(records => {
      if (!opened && !confirmed) {
        for (const record of records) {
          for (const node of [record.target,...record.addedNodes]) {
            const el = node instanceof Element ? node : node.parentElement;
            if (!el) continue;
            const notice = el.closest(notices);
            if (notice && fresh(notice)) confirmed = true;
            if (node !== record.target &&
              [...el.querySelectorAll(notices)].some(fresh)) confirmed = true;
          }
        }
      }
      check();
    });
    function dismiss(event: PointerEvent) {
      if (!opened && !before && event.target instanceof Element && !event.target.closest(controls)) close();
    }
    document.addEventListener("pointerdown",dismiss,true);
    const timer = window.setTimeout(close, 20000);
    function close() {
      if (finished) return;
      finished = true;
      waiting = undefined;
      visibility.disconnect();
      clearTimeout(timer);
      document.removeEventListener("pointerdown",dismiss,true);
      observer.disconnect();
      dispose?.();
      cancel = () => {};
    }
    cancel = close;
    observer.observe(document.body,{subtree:true,childList:true,characterData:true,
      attributeFilter:["aria-pressed","aria-label","data-testid","href"]});
  }, {capture:true,passive:true});
}
