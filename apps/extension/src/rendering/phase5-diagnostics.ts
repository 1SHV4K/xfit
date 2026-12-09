import { browser } from "wxt/browser";
import { scrollContainer } from "../integration/x/navigation-layout";

export type DiagIsolationMode = "A" | "B" | "C" | "D" | "E" | "F";

export interface DiagEvent {
  t: number;
  event: string;
  [key: string]: unknown;
}

const STORAGE_KEY = "phase5.diag";
const HEAD_LIMIT = 80;
const TAIL_LIMIT = 220;

interface DiagState {
  enabled: boolean;
  mode: DiagIsolationMode;
  t0: number;
  totalEvents: number;
  droppedMiddle: number;
  head: DiagEvent[];
  tail: DiagEvent[];
  counters: {
    syncs: number;
    reconciles: number;
    domBatches: number;
    resizes: number;
    scrolls: number;
    sheetApplies: number;
    sheetClears: number;
    suppressions: number;
    restorations: number;
  };
  firstDisappearance: DiagEvent | null;
  firstFailure: DiagEvent | null;
  lastPresence: {
    selected: string;
    matchingRows: number;
    presentedRows: number;
    viewportMatches: number;
    mode: string;
  } | null;
}

const state: DiagState = {
  enabled: false,
  mode: "E",
  t0: performance.now(),
  totalEvents: 0,
  droppedMiddle: 0,
  head: [],
  tail: [],
  counters: {
    syncs: 0,
    reconciles: 0,
    domBatches: 0,
    resizes: 0,
    scrolls: 0,
    sheetApplies: 0,
    sheetClears: 0,
    suppressions: 0,
    restorations: 0,
  },
  firstDisappearance: null,
  firstFailure: null,
  lastPresence: null,
};

const listeners = new Set<() => void>();
let initialized = false;

function notify() {
  for (const fn of listeners) fn();
}

function normalizeMode(value: unknown): DiagIsolationMode {
  return value === "A" ||
    value === "B" ||
    value === "C" ||
    value === "D" ||
    value === "E" ||
    value === "F"
    ? value
    : "E";
}

function applyConfig(raw: unknown) {
  const cfg =
    raw && typeof raw === "object"
      ? (raw as { enabled?: unknown; mode?: unknown })
      : {};
  const nextEnabled = cfg.enabled === true;
  const nextMode = normalizeMode(cfg.mode);
  const changed = state.enabled !== nextEnabled || state.mode !== nextMode;
  if (nextEnabled && !state.enabled) {
    clearPhase5Trace();
  }
  state.enabled = nextEnabled;
  state.mode = nextMode;
  if (changed && nextEnabled) {
    recordDiag("diag:configured", { mode: nextMode });
  }
  if (changed) notify();
}

export function initPhase5Diagnostics() {
  if (initialized) return;
  initialized = true;
  browser.storage.local
    .get(STORAGE_KEY)
    .then((res) => applyConfig(res[STORAGE_KEY]))
    .catch(() => {});
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && Object.hasOwn(changes, STORAGE_KEY)) {
      applyConfig(changes[STORAGE_KEY]?.newValue);
    }
  });
}

export function isDiagEnabled() {
  return state.enabled;
}

export function diagIsolationMode(): DiagIsolationMode {
  return state.enabled ? state.mode : "E";
}

export function subscribeDiag(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function clearPhase5Trace() {
  state.t0 = performance.now();
  state.totalEvents = 0;
  state.droppedMiddle = 0;
  state.head = [];
  state.tail = [];
  state.firstDisappearance = null;
  state.firstFailure = null;
  state.lastPresence = null;
  state.counters = {
    syncs: 0,
    reconciles: 0,
    domBatches: 0,
    resizes: 0,
    scrolls: 0,
    sheetApplies: 0,
    sheetClears: 0,
    suppressions: 0,
    restorations: 0,
  };
  notify();
}

export function recordDiag(
  event: string,
  details?: Record<string, unknown>,
) {
  if (!state.enabled) return;
  const entry: DiagEvent = {
    t: Math.round(performance.now() - state.t0),
    event,
    ...details,
  };
  state.totalEvents++;
  if (state.head.length < HEAD_LIMIT) {
    state.head.push(entry);
  } else {
    if (state.tail.length >= TAIL_LIMIT) {
      state.tail.shift();
      state.droppedMiddle++;
    }
    state.tail.push(entry);
  }
  if (
    !state.firstFailure &&
    (event === "native:geometry-fail" || event === "diag:disappeared")
  ) {
    state.firstFailure = entry;
  }
  console.debug("[XBM-P5]", event, entry);
}

export function bumpDiagCounter(key: keyof DiagState["counters"]) {
  if (!state.enabled) return;
  state.counters[key]++;
}

export function trackPresenceTransition(next: {
  selected: string;
  mode: string;
  matchingRows: number;
  presentedRows: number;
  viewportMatches: number;
  reason: string | null;
}) {
  if (!state.enabled) return;
  const prev = state.lastPresence;
  if (
    prev &&
    prev.selected === next.selected &&
    prev.matchingRows > 0 &&
    (prev.presentedRows > 0 || prev.viewportMatches > 0) &&
    (next.matchingRows === 0 ||
      next.presentedRows === 0 ||
      next.viewportMatches === 0 ||
      (prev.mode === "native-category" && next.mode !== "native-category"))
  ) {
    recordDiag("diag:disappeared", {
      selected: next.selected,
      prevMatching: prev.matchingRows,
      prevPresented: prev.presentedRows,
      prevViewport: prev.viewportMatches,
      prevMode: prev.mode,
      nextMatching: next.matchingRows,
      nextPresented: next.presentedRows,
      nextViewport: next.viewportMatches,
      nextMode: next.mode,
      reason: next.reason,
    });
  }
  state.lastPresence = {
    selected: next.selected,
    mode: next.mode,
    matchingRows: next.matchingRows,
    presentedRows: next.presentedRows,
    viewportMatches: next.viewportMatches,
  };
}

function parseTranslateY(transform: string) {
  if (!transform || transform === "none") return null;
  try {
    const m = new DOMMatrixReadOnly(transform);
    return m.is2D ? Math.round(m.f) : null;
  } catch {
    return null;
  }
}

export function snapshotFeedGeometry(
  feed: HTMLElement | null,
  matchedSet?: Set<HTMLElement>,
) {
  if (!feed) return null;
  const host = document.querySelector("x-bookmark-library");
  const navBottom = host ? Math.round(host.getBoundingClientRect().bottom) : null;
  const feedRect = feed.getBoundingClientRect();
  const articles = Array.from(feed.querySelectorAll<HTMLElement>("article")).filter(
    (a) => !a.parentElement?.closest("article"),
  );
  let list: HTMLElement | null = null;
  for (const a of articles) {
    for (let el = a.parentElement; el && el !== feed; el = el.parentElement) {
      if (el.childElementCount !== 1) break;
      const pos = el.style.position || getComputedStyle(el).position;
      if (pos === "absolute" && el.parentElement && feed.contains(el.parentElement)) {
        list = el.parentElement;
        break;
      }
    }
    if (list) break;
  }
  const listRect = list ? list.getBoundingClientRect() : null;
  const cells = list
    ? Array.from(list.children)
        .filter((el): el is HTMLElement => el instanceof HTMLElement)
        .slice(0, 12)
        .map((cell, index) => {
          const cs = getComputedStyle(cell);
          const r = cell.getBoundingClientRect();
          const article = cell.querySelector("article");
          const ar = article?.getBoundingClientRect();
          return {
            i: index,
            hasArticle: !!article,
            isMatch: !!(article && matchedSet?.has(article)),
            inlinePos: cell.style.position || null,
            compPos: cs.position,
            inlineY: parseTranslateY(cell.style.transform),
            compY: parseTranslateY(cs.transform),
            compVis: cs.visibility,
            compDisp: cs.display,
            inlineDisp: cell.style.display || null,
            h: Math.round(r.height),
            top: Math.round(r.top),
            artTop: ar ? Math.round(ar.top) : null,
            artH: ar ? Math.round(ar.height) : null,
          };
        })
    : articles.slice(0, 12).map((article, index) => {
        const cs = getComputedStyle(article);
        const r = article.getBoundingClientRect();
        return {
          i: index,
          hasArticle: true,
          isMatch: !!matchedSet?.has(article),
          compPos: cs.position,
          compVis: cs.visibility,
          compDisp: cs.display,
          inlineDisp: article.style.display || null,
          h: Math.round(r.height),
          top: Math.round(r.top),
        };
      });

  const root = scrollContainer(feed);
  return {
    navBottom,
    viewportH: window.innerHeight,
    scrollY: Math.round(window.scrollY),
    scrollTop: root ? Math.round(root.scrollTop) : null,
    scrollH: Math.round((root ?? document.documentElement).scrollHeight),
    feedTop: Math.round(feedRect.top),
    feedH: Math.round(feedRect.height),
    listTop: listRect ? Math.round(listRect.top) : null,
    listH: listRect ? Math.round(listRect.height) : null,
    listInlineMinH: list?.style.minHeight || null,
    listChildren: list?.childElementCount ?? null,
    articles: articles.length,
    cells,
  };
}

export function observeFeedForDiagnostics(feed: HTMLElement) {
  if (!state.enabled) return () => {};
  let frame = 0;
  let scrollFrame = 0;
  let addedArticles = 0;
  let removedArticles = 0;
  let styleMutations = 0;
  let listChildChanges = 0;
  const changedCells = new Map<HTMLElement, string>();
  let lastListH = Math.round(feed.getBoundingClientRect().height);
  const root = scrollContainer(feed);
  let lastScrollY = Math.round(window.scrollY);
  let lastScrollTop = root ? Math.round(root.scrollTop) : 0;
  let lastScrollH = Math.round((root ?? document.documentElement).scrollHeight);

  function flushDom() {
    frame = 0;
    if (!addedArticles && !removedArticles && !listChildChanges && !changedCells.size) {
      styleMutations = 0;
      return;
    }
    state.counters.domBatches++;
    const sampleCells = [...changedCells.entries()].slice(0, 6).map(([el, attr]) => {
      const cs = getComputedStyle(el);
      return {
        attr,
        inlinePos: el.style.position || null,
        compPos: cs.position,
        inlineY: parseTranslateY(el.style.transform),
        compY: parseTranslateY(cs.transform),
        h: Math.round(el.getBoundingClientRect().height),
      };
    });
    recordDiag("dom:batch", {
      addedArticles,
      removedArticles,
      listChildChanges,
      styleMutations,
      changedCellCount: changedCells.size,
      sampleCells,
      snap: snapshotFeedGeometry(feed),
    });
    addedArticles = 0;
    removedArticles = 0;
    listChildChanges = 0;
    styleMutations = 0;
    changedCells.clear();
  }

  const mo = new MutationObserver((records) => {
    for (const r of records) {
      const target = r.target instanceof Element ? r.target : null;
      if (!target || target.closest("x-bookmark-action,x-bookmark-library")) continue;
      if (r.type === "childList") {
        for (const n of r.addedNodes) {
          if (n instanceof Element) {
            if (n.matches("article")) addedArticles++;
            else addedArticles += n.querySelectorAll("article").length;
          }
        }
        for (const n of r.removedNodes) {
          if (n instanceof Element) {
            if (n.matches("article")) removedArticles++;
            else removedArticles += n.querySelectorAll("article").length;
          }
        }
        if (target.querySelector("article") || target.closest("section")) {
          listChildChanges++;
        }
      } else if (r.type === "attributes" && !target.parentElement?.closest("article")) {
        styleMutations++;
        if (r.attributeName === "style" || r.attributeName === "class") {
          const val = target.getAttribute(r.attributeName);
          if (r.oldValue !== val && target instanceof HTMLElement) {
            changedCells.set(target, r.attributeName);
          }
        }
      }
    }
    if (
      !frame &&
      (addedArticles || removedArticles || listChildChanges || changedCells.size)
    ) {
      frame = requestAnimationFrame(flushDom);
    }
  });
  mo.observe(feed, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeOldValue: true,
    attributeFilter: ["style", "class", "hidden", "aria-hidden"],
  });

  const ro = new ResizeObserver(() => {
    const snap = snapshotFeedGeometry(feed);
    const nextH = snap?.listH ?? snap?.feedH ?? 0;
    if (Math.abs(nextH - lastListH) >= 4) {
      lastListH = nextH;
      state.counters.resizes++;
      recordDiag("resize:feed", {
        listH: snap?.listH,
        feedH: snap?.feedH,
        listInlineMinH: snap?.listInlineMinH,
        scrollH: snap?.scrollH,
        articles: snap?.articles,
      });
    }
  });
  ro.observe(feed);

  function onScroll() {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      const sy = Math.round(window.scrollY);
      const st = root ? Math.round(root.scrollTop) : 0;
      const sh = Math.round((root ?? document.documentElement).scrollHeight);
      if (
        Math.abs(sy - lastScrollY) >= 20 ||
        Math.abs(st - lastScrollTop) >= 20 ||
        Math.abs(sh - lastScrollH) >= 20
      ) {
        lastScrollY = sy;
        lastScrollTop = st;
        lastScrollH = sh;
        state.counters.scrolls++;
        recordDiag("scroll:change", {
          scrollY: sy,
          scrollTop: root ? st : null,
          scrollH: sh,
        });
      }
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  root?.addEventListener("scroll", onScroll, { passive: true });

  return () => {
    cancelAnimationFrame(frame);
    cancelAnimationFrame(scrollFrame);
    mo.disconnect();
    ro.disconnect();
    window.removeEventListener("scroll", onScroll);
    root?.removeEventListener("scroll", onScroll);
  };
}

export function exportPhase5Trace(extra?: Record<string, unknown>) {
  return {
    diagVersion: 1,
    enabled: state.enabled,
    isolationMode: state.mode,
    path: location.pathname,
    elapsedMs: Math.round(performance.now() - state.t0),
    totalEvents: state.totalEvents,
    droppedMiddleEvents: state.droppedMiddle,
    counters: { ...state.counters },
    firstFailure: state.firstFailure,
    firstDisappearance: state.firstDisappearance,
    ...extra,
    events: [...state.head, ...state.tail],
  };
}
