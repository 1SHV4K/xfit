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
  function release(el: HTMLElement, slot: Slot) {
    if (slot.loading) running--;
    slot.loading = false;
    slot.controller?.abort();
    slot.controller = undefined;
    mounted.delete(el);
  }
  function pump() {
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
            mounted.delete(el);
            if (!slot.near && status.state === "timeout") release(el, slot);
            else slot.report(false, true);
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
    slots.set(el, slot);
    observer.observe(el);
    return () => {
      observer.unobserve(el);
      slots.delete(el);
      release(el, slot);
      el.style.minHeight = "";
      queueMicrotask(pump);
    };
  };
}
