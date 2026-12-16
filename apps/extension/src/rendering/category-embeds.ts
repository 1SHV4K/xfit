import { mountIsolatedEmbedFrame } from "./isolated-embed-client";

export type PreviewState = "loading" | "rendered" | "unavailable";
type Slot = {
  id: string;
  near: boolean;
  loading: boolean;
  seen: boolean;
  failed: boolean;
  controller?: AbortController;
  report: (state: PreviewState) => void;
};

// The official iframe owns playback. Focus changes never dispose a widget.
// Once a card has entered the viewport, only re-admit it on actual re-entry.
export function categoryEmbeds(dark: boolean) {
  const slots = new Map<HTMLElement, Slot>();
  const mounted = new Set<HTMLElement>();
  let running = 0;

  function release(el: HTMLElement, slot: Slot) {
    if (slot.loading) running--;
    slot.loading = false;
    if (el.offsetHeight) el.style.minHeight = el.offsetHeight + "px";
    slot.controller?.abort();
    delete slot.controller;
    mounted.delete(el);
  }

  function suspend(el: HTMLElement, slot: Slot) {
    if (!slot.controller) return;
    release(el, slot);
    slot.report("loading");
  }
  function stop() {
    for (const el of mounted) suspend(el, slots.get(el)!);
  }
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement;
      const slot = slots.get(el);
      if (!slot) continue;
      if (entry.isIntersecting) slot.seen = true;
      if (!slot.seen) continue;
      slot.near = entry.isIntersecting;
      if (!slot.near && !slot.loading) suspend(el, slot);
    }
    pump();
  });

  function pump() {
    if (document.hidden || running >= 2) return;
    const pending = [...slots].filter(([el,s]) =>
      s.near && !s.failed && !s.controller && el.isConnected);
    const distance = (el: HTMLElement) => {
      const rect = el.getBoundingClientRect();
      return Math.max(0, rect.top - innerHeight, -rect.bottom);
    };
    pending.sort(([a],[b]) => distance(a) - distance(b));
    for (const [el, slot] of pending) {
      if (running >= 2) break;
      if (mounted.size >= 15) {
        const victim = [...mounted].find(node => !slots.get(node)!.near);
        if (!victim) break;
        const old = slots.get(victim)!;
        release(victim, old);
        old.report("loading");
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
          if (status.state === "rendered") {
            if (slot.seen && !slot.near) {
              suspend(el, slot);
              pump();
              return;
            }
            slot.report("rendered");
          } else {
            slot.failed = true;
            release(el, slot);
            el.style.minHeight = "";
            slot.report("unavailable");
          }
          pump();
        },
      });
    }
  }
  function visibility() {
    if (document.hidden) stop();
    else pump();
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const el = entry.target as HTMLElement;
      const slot = slots.get(el);
      if (!slot) continue;
      if (!slot.seen) slot.near = entry.isIntersecting;
    }
    pump();
  }, {rootMargin: "240px 0px"});
  function register(el: HTMLElement, id: string, report: Slot["report"]) {
    const slot: Slot = {id, report, near: false, loading: false, seen: false, failed: false};
    if (!slots.size) {
      document.addEventListener("visibilitychange", visibility);
      window.addEventListener("pagehide", stop);
      window.addEventListener("pageshow", visibility);
    }
    slots.set(el, slot);
    visible.observe(el);
    observer.observe(el);
    return () => {
      visible.unobserve(el);
      observer.unobserve(el);
      release(el, slot);
      slots.delete(el);
      if (!slots.size) {
        document.removeEventListener("visibilitychange", visibility);
        window.removeEventListener("pagehide", stop);
        window.removeEventListener("pageshow", visibility);
      }
      el.style.minHeight = "";
      queueMicrotask(pump);
    };
  }
  return register;
}
