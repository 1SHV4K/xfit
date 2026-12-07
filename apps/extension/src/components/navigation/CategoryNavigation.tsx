import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { categories, categoryName } from "../../types/category";
import type { ExperimentalBookmark } from "../../types/bookmark";
import { CategoryTab } from "../categories/CategoryTab";
import { usePopupAnchor } from "../popup/PopupAnchor";
import {
  scrollContainer,
  stickyHeader,
} from "../../integration/x/navigation-layout";
import { findBookmarksPageContainer } from "../../integration/x/page-adapter";
import { applyShadowStyles } from "../../integration/x/theme-adapter";
import css from "../../../entrypoints/content/style.css?inline";

type Id = string | null;
type Option = { id: Id; label: string };
function SwitchPopup({
  options,
  selected,
  anchor,
  choose,
  close,
}: {
  options: Option[];
  selected: Id;
  anchor: HTMLElement;
  choose: (id: Id) => void;
  close: () => void;
}) {
  const ref = usePopupAnchor(anchor, close);
  return (
    <div
      ref={ref}
      className="picker switch-popup"
      role="dialog"
      aria-label="Switch category"
      onKeyDown={(event) => {
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>(
            "button:enabled",
          ),
        );
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        if (["Home", "End", "ArrowUp", "ArrowDown"].includes(event.key)) {
          event.preventDefault();
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? buttons.length - 1
                : (index +
                    (event.key === "ArrowUp" ? -1 : 1) +
                    buttons.length) %
                  buttons.length;
          buttons[next]?.focus();
        }
      }}
    >
      {options.map(({ id, label }) => (
        <CategoryTab
          key={id ?? "none"}
          active={selected === id}
          select={() => {
            close();
            anchor.focus({ preventScroll: true });
            choose(id);
          }}
        >
          {label}
        </CategoryTab>
      ))}
      <button disabled>Create Category</button>
    </div>
  );
}

export function CategoryNavigation({
  rows,
  selected,
  select,
}: {
  rows: ExperimentalBookmark[];
  selected: Id;
  select: (id: Id) => void;
}) {
  const expanded = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<ShadowRoot | null>(null);
  const [compact, setCompact] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const root = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const section = expanded.current!;
    const host = (section.getRootNode() as ShadowRoot).host as HTMLElement;
    const column = findBookmarksPageContainer();
    const preceding = host.previousElementSibling;
    if (!column || !preceding) return;
    const header = stickyHeader(preceding, column);
    root.current = scrollContainer(host);
    const parent = host.parentElement!;
    // Without sticky chrome, use an extension-owned sticky sibling only
    // where the header and posts share a verified column-sized flow box.
    const standalone =
      !header &&
      parent.contains(column.querySelector("article")) &&
      parent.contains(column.querySelector("h1,h2,[role=heading]")) &&
      ["block", "flex", "grid"].includes(getComputedStyle(parent).display) &&
      (getComputedStyle(parent).display !== "flex" ||
        getComputedStyle(parent).flexDirection === "column");
    if (
      header
        ? header !== preceding ||
          scrollContainer(header) !== root.current ||
          getComputedStyle(header).position !== "sticky"
        : !standalone
    )
      return;
    const owner = header ?? parent;
    for (const stale of owner.querySelectorAll(":scope > x-bookmark-dock"))
      stale.remove();
    const dock = document.createElement("x-bookmark-dock");
    const shadow = dock.attachShadow({ mode: "open" });
    applyShadowStyles(shadow, css);
    if (header) header.append(dock);
    else {
      Object.assign(dock.style, { position: "sticky", top: "0", zIndex: "2" });
      parent.prepend(dock);
    }
    function syncTheme() {
      for (let n: HTMLElement | null = owner; n; n = n.parentElement) {
        const color = getComputedStyle(n).backgroundColor;
        if (color !== "transparent" && color !== "rgba(0, 0, 0, 0)") {
          dock.style.setProperty("--surface", color);
          break;
        }
      }
    }
    const theme = new MutationObserver(syncTheme);
    for (let n: HTMLElement | null = owner; n; n = n.parentElement)
      theme.observe(n, { attributeFilter: ["class", "style", "data-theme"] });
    syncTheme();
    const recover = new MutationObserver(() => {
      if (
        !host.isConnected ||
        !owner.isConnected ||
        dock.parentElement === owner
      )
        return;
      if (header) header.append(dock);
      else parent.prepend(dock);
    });
    recover.observe(owner, { childList: true });
    setSlot(shadow);
    let intersection: IntersectionObserver | undefined;
    const measure = () => {
      intersection?.disconnect();
      const offset = Math.max(
        0,
        header
          ? header.getBoundingClientRect().height +
              (parseFloat(getComputedStyle(header).top) || 0)
          : dock.getBoundingClientRect().height,
      );
      intersection = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.rootBounds) return;
          const past = entry.boundingClientRect.bottom <= entry.rootBounds.top;
          setCompact(past);
          if (!past) setAnchor(null);
        },
        {
          root: root.current,
          rootMargin: `-${offset}px 0px 0px 0px`,
          threshold: [0, 1],
        },
      );
      intersection.observe(section);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(header ?? dock);
    if (root.current) resize.observe(root.current);
    measure();
    return () => {
      theme.disconnect();
      recover.disconnect();
      resize.disconnect();
      intersection?.disconnect();
      dock.remove();
    };
  }, []);
  const counts = new Map<Id, number>();
  for (const row of rows)
    counts.set(row.categoryId, (counts.get(row.categoryId) ?? 0) + 1);
  const options: Option[] = [
    { id: "all", label: "All Bookmarks" },
    ...[null, ...categories.map((c) => c.id)].map((id) => ({
      id,
      label: categoryName(id) + " (" + (counts.get(id) ?? 0) + ")",
    })),
  ];
  return (
    <>
      <div ref={expanded} className="expanded-nav">
        <h2>Categories</h2>
        <div className="bar" role="group" aria-label="Bookmark categories">
          {options.map(({ id, label }) => (
            <CategoryTab
              key={id ?? "none"}
              active={id === selected}
              select={() => select(id)}
            >
              {label}
            </CategoryTab>
          ))}
          <button disabled title="Category creation is planned">
            Create Category
          </button>
          <button disabled title="Category management is planned">
            Manage Categories
          </button>
        </div>
      </div>
      {compact &&
        slot &&
        createPortal(
          <nav aria-label="Compact category navigation" className="compact-nav">
            <button
              aria-label="Switch category"
              aria-haspopup="dialog"
              aria-expanded={!!anchor}
              onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
            >
              <span aria-hidden="true">▱ </span>
              {selected === "all"
                ? "All Bookmarks"
                : categoryName(selected)}{" "}
              <span aria-hidden="true">▾</span>
            </button>
            <button
              aria-label="Scroll to top"
              onClick={() => {
                (root.current ?? window).scrollTo({
                  top: 0,
                  behavior: "instant",
                });
              }}
            >
              ↑
            </button>
            {anchor && (
              <SwitchPopup
                options={options}
                selected={selected}
                anchor={anchor}
                close={close}
                choose={select}
              />
            )}
          </nav>,
          slot,
        )}
    </>
  );
}
