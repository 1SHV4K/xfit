import { autoUpdate, computePosition, flip, shift } from "@floating-ui/dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { primaryPermalink } from "../../rendering/native-post-identity";

// A single shadow-DOM control follows the timestamp the user points to.
// It never inserts a child into a site-owned article or bookmark toolbar.
export function NativeCategorizeButton({
  feed,
  choose,
}: {
  feed: HTMLElement;
  choose: (button: HTMLElement, link: HTMLAnchorElement, url: string) => void;
}) {
  const [target, setTarget] = useState<HTMLAnchorElement | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    function inspect(event: Event) {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      const article = link?.closest<HTMLElement>("article");
      setTarget(
        article &&
          link?.querySelector("time") &&
          primaryPermalink(article)?.link === link
          ? link
          : null,
      );
    }
    feed.addEventListener("pointerover", inspect);
    feed.addEventListener("focusin", inspect);
    return () => {
      feed.removeEventListener("pointerover", inspect);
      feed.removeEventListener("focusin", inspect);
    };
  }, [feed]);
  useLayoutEffect(() => {
    const el = button.current;
    if (!target || !el) return;
    let live = true;
    const stop = autoUpdate(target, el, () => {
      if (!target.isConnected || !feed.contains(target)) {
        setTarget(null);
        return;
      }
      void computePosition(target, el, {
        strategy: "fixed",
        placement: "right-start",
        middleware: [flip(), shift({ padding: 4 })],
      }).then(({ x, y }) => {
        if (live)
          Object.assign(el.style, {
            left: x + "px",
            top: y + "px",
            visibility: "visible",
          });
      });
    });
    return () => {
      live = false;
      stop();
    };
  }, [target, feed]);
  if (!target) return null;
  return (
    <button
      ref={button}
      style={{ position: "fixed", visibility: "hidden", zIndex: 2 }}
      onClick={(event) => {
        const article = target.closest<HTMLElement>("article");
        const ref = article && primaryPermalink(article);
        if (ref?.link === target && feed.contains(target))
          choose(event.currentTarget, target, ref.url);
        else setTarget(null);
      }}
    >
      Categorize this post
    </button>
  );
}
