import { scrollContainer } from "./navigation-layout";
import { findAnchors, findBookmarksPageContainer } from "./page-adapter";
import {
  detectPageContext,
  historyAnchors,
  type XPageContext,
} from "./history-adapter";
import { diagnostic, diagnosticsEnabled } from "./diagnostics";
import { bumpDiagCounter, recordDiag } from "../../rendering/phase5-diagnostics";

interface View {
  render(feed: HTMLElement | null, rowsOnly: boolean): void;
  dispose(): void;
}
interface Mounted {
  view: View;
  host: HTMLElement;
  anchor: Element;
  scrollRoot: HTMLElement | null;
  feed: HTMLElement | null;
  context: XPageContext;
  rowsOnly: boolean;
}

const hostTag = "x-bookmark-library";
// React replacements can copy a host element without copying its shadow root.
const owner = crypto.randomUUID();
const ownedHost = hostTag + '[data-library-owner="' + owner + '"]';
const attributes = [
  "aria-label",
  "role",
  "data-testid",
  "aria-selected",
  "aria-labelledby",
  "aria-controls",
  "aria-hidden",
  "hidden",
  "id",
  "href",
];

export function trackPage(
  url: URL,
  mount: (
    host: HTMLElement,
    category: string | null,
    remember: (id: string | null) => void,
  ) => View,
) {
  let current: Mounted | undefined;
  let category: string | null = "all";
  let context: XPageContext = "unknown";
  let disposed = false;
  let queued = false;
  let observed: Element[] = [];
  let hidden = false;
  let lastLayout = "";
  let firstMount = true;
  let lastScheduled = "";
  let observedList: HTMLElement | undefined;

  function log(event: string, reason: string) {
    if (!diagnosticsEnabled) return;
    diagnostic(event, {
      path: url.pathname,
      context,
      reason,
      observerAttached: observed.length > 0,
      anchorConnected: !!current?.anchor.isConnected,
      hostConnected: !!current?.host.isConnected,
      hosts: document.getElementsByTagName(hostTag).length,
      feedConnected: !!current?.feed?.isConnected,
    });
  }
  function clear(reason: string) {
    if (!current) return;
    log("Cleanup triggered", reason);
    const old = current;
    current = undefined;
    old.view.dispose();
    old.host.remove();
    hidden = false;
    log("React root unmounted", reason);
  }

  const observer = new MutationObserver((records) => {
    const relevant = records.find((record) => {
      const target =
        record.target instanceof Element
          ? record.target
          : record.target.parentElement;
      if (!target || target.closest("article,[role=article]")) return false;
      if (record.attributeName === "style" || record.attributeName === "class")
        return diagnosticsEnabled && !!current && target.contains(current.host);
      if (
        record.type === "childList" &&
        !record.removedNodes.length &&
        record.addedNodes.length === 1 &&
        record.addedNodes[0] === current?.host
      )
        return false;
      return true;
    });
    if (!relevant || queued || disposed) return;
    queued = true;
    const reason = relevant.attributeName ?? relevant.type;
    if (lastScheduled !== reason) log("Reconciliation scheduled", reason);
    lastScheduled = reason;
    queueMicrotask(() => {
      queued = false;
      if (!disposed) reconcile(reason);
    });
  });

  function bind(target: Element, list?: HTMLElement) {
    const chain: Element[] = [];
    for (let el: Element | null = target; el; el = el.parentElement)
      chain.push(el);
    if (
      observedList === list &&
      observed.length === chain.length &&
      chain.every((el, i) => observed[i] === el)
    )
      return;
    if (observed.length) {
      observer.disconnect();
      log("MutationObserver disconnected", "rebind");
    }
    observed = chain;
    observedList = list;
    const filter = diagnosticsEnabled
      ? [...attributes, "class", "style"]
      : attributes;
    observer.observe(target, {
      childList: true,
      subtree: true,
      attributeFilter: filter,
    });
    if (list)
      observer.observe(list, {
        subtree: true,
        childList: true,
        characterData: true,
        attributeFilter: filter,
      });
    for (const ancestor of chain.slice(1))
      observer.observe(ancestor, {
        childList: true,
        ...(diagnosticsEnabled
          ? { attributeFilter: ["style", "class", "hidden"] }
          : {}),
      });
    log("MutationObserver attached", "layout scope");
  }

  function reconcile(reason: string) {
    bumpDiagCounter("reconciles");
    try {
      const column = findBookmarksPageContainer();
      const next = detectPageContext(url, column);
      // Bind before resolving or mounting so a failure cannot strand the observer.
      bind(
        column ??
          document.querySelector("main") ??
          document.querySelector("#react-root") ??
          document.body,
        next.list,
      );
      if (!lastLayout || context !== next.context) {
        context = next.context;
        log("Context changed", reason);
        if (context === "unknown") log("Active tab ambiguous", reason);
      }
      if (context === "history-likes") category = "all";
      for (const copy of column?.querySelectorAll(ownedHost) ?? []) {
        if (copy !== current?.host) copy.remove();
      }
      const layout =
        column &&
        (context === "legacy-bookmarks"
          ? findAnchors(column)
          : context === "history-bookmarks" && next.list && next.selected
            ? historyAnchors(column, next.list, next.selected)
            : null);
      const rowsOnly = !!(layout && "rowsOnly" in layout && layout.rowsOnly);
      const boundaryReason =
        layout && "reason" in layout
          ? String(layout.reason)
          : "feed pending or uncertain";
      const summary = [context, !!layout, !!layout?.feed, boundaryReason].join(
        "/",
      );
      const changed = lastLayout !== summary;
      if (changed) {
        lastLayout = summary;
        log(
          "Layout",
          layout
            ? layout.feed
              ? rowsOnly
                ? boundaryReason
                : "anchor and feed available"
              : boundaryReason
            : context === "unknown"
              ? "waiting for confirmed tab"
              : context === "history-likes"
                ? "Likes selected"
                : "unsupported anchor",
        );
      }
      if (current && !current.host.isConnected)
        log("Extension host disconnected", reason);
      if (current && !current.anchor.isConnected)
        log("Insertion anchor disconnected", reason);
      if (!layout) {
        clear(context);
        if (changed) {
          log("Remount rejected", context);
          log("Reconciliation completed", reason);
        }
        return;
      }
      const active = current;
      if (!active || active.anchor !== layout.anchor)
        log(
          active ? "Insertion anchor replaced" : "Insertion anchor discovered",
          reason,
        );
      if (active?.feed !== layout.feed && (active?.feed || layout.feed))
        log(
          active?.feed ? "Native feed replaced" : "Native feed discovered",
          reason,
        );
      const valid =
        active &&
        active.context === context &&
        active.anchor === layout.anchor &&
        active.scrollRoot === scrollContainer(active.host) &&
        active.host.isConnected &&
        layout.anchor.isConnected &&
        active.host.parentElement === layout.parent &&
        (layout.before === active.host ||
          active.host.nextElementSibling === layout.before);
      let updated = false;
      if (valid) {
        active.anchor = layout.anchor;
        if (active.feed !== layout.feed || active.rowsOnly !== rowsOnly) {
          active.feed = layout.feed;
          active.rowsOnly = rowsOnly;
          active.view.render(layout.feed, rowsOnly);
          updated = true;
        }
      } else {
        const before =
          active && layout.before === active.host
            ? active.host.nextElementSibling
            : layout.before;
        clear("stale host or placement");
        log("Remount attempted", firstMount ? "initial mount" : reason);
        const host = document.createElement(hostTag);
        log("Extension host created", reason);
        host.dataset.libraryOwner = owner;
        layout.parent.insertBefore(host, before?.isConnected ? before : null);
        try {
          const view = mount(host, category, (id) => {
            if (current?.host === host) category = id;
          });
          current = {
            view,
            rowsOnly,
            host,
            anchor: layout.anchor,
            scrollRoot: scrollContainer(host),
            feed: layout.feed,
            context,
          };
          log("Extension host connected", reason);
          view.render(layout.feed, rowsOnly);
          log("React root mounted", reason);
          log("Remount succeeded", reason);
          firstMount = false;
          updated = true;
        } catch (error) {
          host.remove();
          throw error;
        }
      }
      if (diagnosticsEnabled && current) {
        const invisible =
          !current.host.checkVisibility({
            visibilityProperty: true,
            opacityProperty: true,
          }) || !current.host.getClientRects().length;
        if (hidden !== invisible) {
          hidden = invisible;
          log(
            invisible ? "Extension host hidden" : "Extension host visible",
            reason,
          );
        }
      }
      if (changed || updated) log("Reconciliation completed", reason);
      if (changed || updated) {
        recordDiag("lifecycle:reconcile", {
          reason,
          context,
          rowsOnly,
          boundaryReason,
          updated,
          changed,
          feedConnected: !!layout.feed?.isConnected,
        });
      }
    } catch {
      log("Runtime error", "layout reconciliation");
      clear("runtime error");
    }
  }
  reconcile("route entry");
  return () => {
    disposed = true;
    observer.disconnect();
    observed = [];
    observedList = undefined;
    log("MutationObserver disconnected", "route disposal");
    clear("route disposal");
  };
}
