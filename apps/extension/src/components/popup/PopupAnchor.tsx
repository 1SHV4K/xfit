import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from "@floating-ui/dom";
import { useLayoutEffect, useRef } from "react";
export function usePopupAnchor(anchor: HTMLElement, close: () => void, focus = true) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const popup = ref.current!;
    let active = true;
    let needsFocus = focus;
    const update = () => {
      if (!anchor.isConnected) {
        close();
        return;
      }
      void computePosition(anchor, popup, {
        strategy: "fixed",
        placement: "bottom-start",
        middleware: [offset(6), flip(), shift({ padding: 8 })],
      }).then(({ x, y }) => {
        if (active)
          Object.assign(popup.style, {
            left: x + "px",
            top: y + "px",
            visibility: "visible",
          });
        if (active && needsFocus) {
          (popup.querySelector<HTMLInputElement>('input[type="search"]') ?? popup.querySelector("button"))?.focus({ preventScroll: true });
          needsFocus = false;
        }
      });
    };
    const stop = autoUpdate(anchor, popup, update);
    const observer = new MutationObserver(() => {
      if (!anchor.isConnected) close();
    });
    for (
      let node: Node | null = anchor;
      node;
      node = node.parentNode ?? (node instanceof ShadowRoot ? node.host : null)
    )
      observer.observe(node, { childList: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      const root = popup.getRootNode() as ShadowRoot;
      if (target !== root.host && !event.composedPath().includes(anchor))
        close();
    };
    const inside = (event: Event) => {
      if (
        !event.composedPath().includes(popup) &&
        !event.composedPath().includes(anchor)
      )
        close();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        anchor.focus({preventScroll:true});
      }
    };
    const root = popup.getRootNode();
    root.addEventListener("pointerdown", inside);
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      active = false;
      stop();
      observer.disconnect();
      root.removeEventListener("pointerdown", inside);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [anchor, close, focus]);
  return ref;
}
