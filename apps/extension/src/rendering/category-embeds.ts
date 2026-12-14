import { mountIsolatedEmbedFrame } from "./isolated-embed-client";

type Slot = {
  id: string;
  near: boolean;
  loading: boolean;
  controller?: AbortController | undefined;
  report: (ready: boolean, failed: boolean) => void;
};

// The iframe owns its player. Keep it mounted across appends and height updates.
export function categoryEmbeds(dark: boolean) {
  const slots = new Map<HTMLElement, Slot>();
  const mounted = new Set<HTMLElement>();
  let running = 0;
  let active: HTMLElement | undefined;
  let watch = 0;
  let focusTimer = 0;
  let root: ShadowRoot;

  // X does not expose playback state. Track only our outer frame, including
  // direct frame-to-frame focus transfers which may not blur window again.
  function stop() {
    const el = active;
    if (!el) return;
    const slot = slots.get(el);
    if (!slot) return;
    el.style.minHeight = el.offsetHeight + "px";
    release(el, slot);
    slot.report(false, false);
  }
  function followFocus() {
    const frame = root.activeElement;
    const next = frame instanceof HTMLIFrameElement ? frame.parentElement : null;
    if (!next || !mounted.has(next) || next === active) return;
    stop();
    active = next;
    visible.observe(next);
    watch = window.setInterval(followFocus, 100);
    pump();
  }
  function onBlur() {
    window.clearTimeout(focusTimer);
    focusTimer = window.setTimeout(followFocus, 0);
  }
  function visibility() {
    if (document.hidden) stop();
    else pump();
  }
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const target = entry.target as HTMLElement;
      if (target !== active && entry.isIntersecting) {
        const slot = slots.get(target);
        visible.unobserve(target);
        if (slot) { slot.near = true; pump(); }
        continue;
      }
      if (target !== active || entry.isIntersecting || !active) continue;
      // Do not reinitialize a stopped frame in the prefetch margin.
      const slot = slots.get(active)!;
      slot.near = false;
      stop();
      visible.observe(target);
    }
  });
  function release(el: HTMLElement, slot: Slot) {
    if (active === el) {
      visible.unobserve(el);
      active = undefined;
      window.clearInterval(watch);
    }
    if (slot.loading) running--;
    slot.loading = false;
    slot.controller?.abort();
    slot.controller = undefined;
    mounted.delete(el);
  }
  function pump() {
    if (document.hidden) return;
    for (const [el, slot] of slots) {
      if (running >= 2) break;
      if (!slot.near || slot.controller || !el.isConnected) continue;
      if (mounted.size >= 15) {
        const victim = [...mounted].find(node => {
          const old = slots.get(node)!;
          return !old.near && !old.loading && !node.matches(":focus-within");
        });
        if (!victim) break;
        const old = slots.get(victim)!;
        victim.style.minHeight = victim.offsetHeight + "px";
        release(victim, old);
        old.report(false, false);
      }
      const controller = new AbortController();
      slot.controller = controller;
      slot.loading = true;
      running++;
      mounted.add(el);
      mountIsolatedEmbedFrame({
        origin: "https://x-bookmark-renderer.pages.dev",
        postId: slot.id,
        theme: dark ? "dark" : "light",
        container: el,
        signal: controller.signal,
        onStatus(status) {
          if (controller.signal.aborted || status.state === "loading") return;
          if (slot.loading) running--;
          slot.loading = false;
          el.style.minHeight = "";
          if (status.state === "rendered") {
            slot.report(true, false);
          } else {
            const retryOnReturn = !slot.near && status.state === "timeout";
            release(el, slot);
            if (!retryOnReturn) {
              // Hold admission until the user explicitly retries.
              slot.controller = controller;
              slot.report(false, true);
            }
          }
          pump();
        },
      });
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const slot = slots.get(entry.target as HTMLElement);
      if (slot) slot.near = entry.isIntersecting;
    }
    pump();
  }, {rootMargin: "240px 0px"});
  return (el: HTMLElement, id: string, report: Slot["report"]) => {
    const slot = {id, report, near: false, loading: false};
    if (!slots.size) {
      root = el.getRootNode() as ShadowRoot;
      window.addEventListener("blur", onBlur);
      document.addEventListener("visibilitychange", visibility);
      window.addEventListener("pagehide", stop);
      window.addEventListener("pageshow", visibility);
    }
    slots.set(el, slot);
    observer.observe(el);
    return () => {
      observer.unobserve(el);
      visible.unobserve(el);
      slots.delete(el);
      if (!slots.size) {
        window.clearTimeout(focusTimer);
        window.removeEventListener("blur", onBlur);
        document.removeEventListener("visibilitychange", visibility);
        window.removeEventListener("pagehide", stop);
        window.removeEventListener("pageshow", visibility);
      }
      release(el, slot);
      el.style.minHeight = "";
      queueMicrotask(pump);
    };
  };
}
