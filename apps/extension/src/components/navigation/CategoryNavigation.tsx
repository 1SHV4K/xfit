import { BookmarkLogo } from "../BookmarkLogo";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCategories } from "../LibraryCategories";
import { CategoryTab } from "../categories/CategoryTab";
import { usePopupAnchor } from "../popup/PopupAnchor";
import {
  scrollContainer,
  stickyHeader,
} from "../../integration/x/navigation-layout";
import { findBookmarksPageContainer } from "../../integration/x/page-adapter";
import { applyShadowStyles } from "../../integration/x/theme-adapter";
import css from "../../../entrypoints/content/style.css?inline";

import { CategoryDot } from "../categories/PostCategoryControl";
type Manage = (mode: "create" | "manage") => void;
type Id = string | null;
type Option = { id: Id; label: string; icon?: string; color?: string };
function SwitchPopup({
  manage,
  options,
  selected,
  anchor,
  choose,
  close,
}: {
  manage: Manage;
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
          <CategoryDot icon={options.find(o => o.id === id)?.icon} color={options.find((o) => o.id === id)?.color} />
          {label}
        </CategoryTab>
      ))}
      <button
        onClick={() => {
          close();
          manage("create");
        }}
      >
        + Create category
      </button>
      <button
        onClick={() => {
          close();
          manage("manage");
        }}
      >
        Manage categories
      </button>
    </div>
  );
}

export function CategoryNavigation({
  manage,
  selected,
  select,
}: {
  selected: Id;
  select: (id: Id) => void;
  manage: Manage;
}) {
  const { categories, categoryName, counts } = useCategories();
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
  const options: Option[] = [
    { id: "all", label: "All Bookmarks" },
    ...[null, ...categories.map((c) => c.id)].map((id) => ({
      id,
      icon: categories.find((c) => c.id === id)?.icon,
      color: categories.find((c) => c.id === id)?.color,
      label:
        categoryName(id) +
        " (" +
        (counts.byCategory[id ?? "__uncategorized__"] ?? 0) +
        ")",
    })),
  ];
  return (
    <>
      <div ref={expanded} className="expanded-nav">
        <div className="category-heading">
          <h2><BookmarkLogo size={24}/> Categories</h2>
          <button aria-label="+ Create category" onClick={() => manage("create")}>+ New</button>
          <button aria-label="Manage categories" onClick={() => manage("manage")}>Manage</button>
        </div>
        <div className="bar" role="group" aria-label="Bookmark categories">
          {options.map(({ id, label }) => (
            <CategoryTab
              key={id ?? "none"}
              active={id === selected}
              select={() => select(id)}
            >
              <CategoryDot icon={options.find(o => o.id === id)?.icon} color={options.find((o) => o.id === id)?.color} />
              {label}
            </CategoryTab>
          ))}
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
              <BookmarkLogo size={20}/>{" "}
              <CategoryDot
                icon={categories.find(c => c.id === selected)?.icon}
                color={categories.find((c) => c.id === selected)?.color}
              />
              {selected === "all" ? "All Bookmarks" : categoryName(selected)}{" "}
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
                manage={manage}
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
