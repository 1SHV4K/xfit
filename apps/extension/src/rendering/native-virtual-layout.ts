import { bumpDiagCounter, recordDiag } from "./phase5-diagnostics";

// The authenticated History sample uses vertical translations on absolute
// single-post cells inside one relative list with a measured minimum height.
export function virtualCell(
  article: HTMLElement,
  feed: HTMLElement | null,
  presentation?: RowPresentation,
) {
  for (
    let el = article.parentElement;
    el && feed?.contains(el) && el !== feed;
    el = el.parentElement
  ) {
    if (el.childElementCount !== 1) break;
    const ownedCell = presentation?.ownsCell(el) ?? false;
    let position: string;
    let transform: string;
    if (ownedCell) {
      position = el.style.position || "absolute";
      transform = el.style.transform;
    } else {
      const style = getComputedStyle(el);
      position = style.position;
      transform = style.transform;
    }
    if (position !== "absolute") {
      if (ownedCell) break;
      continue;
    }
    const list = el.parentElement;
    if (!list || !feed.contains(list) || !transform || transform === "none")
      break;
    const matrix = new DOMMatrixReadOnly(transform);
    const parent = getComputedStyle(list);
    const ownedList = presentation?.ownsList(list) ?? false;
    const minHeight = ownedList
      ? list.style.minHeight
        ? parseFloat(list.style.minHeight)
        : 1
      : parseFloat(parent.minHeight);
    if (
      !matrix.is2D ||
      matrix.a !== 1 ||
      matrix.b ||
      matrix.c ||
      matrix.d !== 1 ||
      matrix.e ||
      parent.position !== "relative" ||
      !(minHeight > 0)
    )
      break;
    return { cell: el, list, y: matrix.f };
  }
  return null;
}

// Non-matching virtual cells keep their layout boxes via visibility:hidden so
// X's ResizeObserver never measures 0px heights or corrupts cached offsets.
// Matching virtual cells switch to flex-ordered flow inside the clipped list,
// while non-virtual normal-flow rows collapse via display:none.
export class RowPresentation {
  private readonly id = crypto.randomUUID();
  private readonly flowHiddenAttr = "data-xbm-hf-" + this.id;
  private readonly virtualHiddenAttr = "data-xbm-hv-" + this.id;
  private readonly listAttr = "data-xbm-vl-" + this.id;
  private readonly cellAttr = "data-xbm-vc-" + this.id;
  private readonly orderAttr = "data-xbm-vo-" + this.id;
  private readonly sheet = new CSSStyleSheet();
  private markedHidden = new Set<HTMLElement>();
  private markedVirtual = false;
  private markedCells = new Set<HTMLElement>();
  private markedList: HTMLElement | null = null;
  private orderRuleCount = -1;

  private syncSheet(count: number) {
    if (count === this.orderRuleCount) return;
    this.orderRuleCount = count;
    const orderRules = Array.from(
      { length: count },
      (_, i) => `[${this.orderAttr}="${i}"] {order:${i - count}!important}`,
    ).join("\n");
    this.sheet.replaceSync(
      `[${this.flowHiddenAttr}] {display:none!important}
[${this.virtualHiddenAttr}] {visibility:hidden!important;pointer-events:none!important}
[${this.listAttr}] {display:flex!important;flex-direction:column!important;align-items:stretch!important;min-height:0!important;height:auto!important;overflow:clip!important}
[${this.cellAttr}] {position:relative!important;transform:none!important;inset:auto!important;flex:0 0 auto!important;width:100%!important}
${orderRules}`,
    );
  }

  ownsCell(el: HTMLElement) {
    return this.markedCells.has(el);
  }

  ownsList(el: HTMLElement) {
    return this.markedList === el;
  }

  hides(article: HTMLElement) {
    return !!article.closest(
      `[${this.flowHiddenAttr}],[${this.virtualHiddenAttr}]`,
    );
  }

  apply(options: {
    list: HTMLElement | null;
    keepCells: HTMLElement[];
    hide: Set<HTMLElement>;
    virtual: boolean;
    compact?: boolean;
  }) {
    const { list, keepCells, hide, virtual, compact = true } = options;
    const nextList = virtual && compact ? list : null;
    const nextCells = virtual && compact ? keepCells : [];
    const nextCellSet = new Set(nextCells);
    this.syncSheet(nextCells.length);

    if (this.markedList && this.markedList !== nextList) {
      this.markedList.removeAttribute(this.listAttr);
    }
    if (nextList && this.markedList !== nextList) {
      nextList.setAttribute(this.listAttr, "");
    }
    this.markedList = nextList;

    for (const el of this.markedCells) {
      if (!nextCellSet.has(el)) {
        el.removeAttribute(this.cellAttr);
        el.removeAttribute(this.orderAttr);
      }
    }
    nextCells.forEach((el, index) => {
      if (!this.markedCells.has(el)) el.setAttribute(this.cellAttr, "");
      const value = String(index);
      if (el.getAttribute(this.orderAttr) !== value) {
        el.setAttribute(this.orderAttr, value);
      }
    });
    this.markedCells = nextCellSet;

    const prevAttr = this.markedVirtual
      ? this.virtualHiddenAttr
      : this.flowHiddenAttr;
    const nextAttr = virtual ? this.virtualHiddenAttr : this.flowHiddenAttr;
    if (prevAttr !== nextAttr) {
      for (const el of this.markedHidden) el.removeAttribute(prevAttr);
      for (const el of hide) el.setAttribute(nextAttr, "");
    } else {
      for (const el of this.markedHidden)
        if (!hide.has(el)) el.removeAttribute(nextAttr);
      for (const el of hide)
        if (!this.markedHidden.has(el)) el.setAttribute(nextAttr, "");
    }
    this.markedHidden = new Set(hide);
    this.markedVirtual = virtual;

    const hasMarks =
      !!this.markedList ||
      this.markedCells.size > 0 ||
      this.markedHidden.size > 0;
    const hadSheet = document.adoptedStyleSheets.includes(this.sheet);
    if (hasMarks && !hadSheet) {
      document.adoptedStyleSheets.push(this.sheet);
    }
    if (hasMarks) {
      bumpDiagCounter("sheetApplies");
      recordDiag("sheet:apply", {
        virtual,
        compact,
        listMarked: !!this.markedList,
        keepCells: this.markedCells.size,
        hiddenCount: this.markedHidden.size,
      });
    }
  }

  clear() {
    const hadMarks =
      !!this.markedList ||
      this.markedCells.size > 0 ||
      this.markedHidden.size > 0;
    this.apply({ list: null, keepCells: [], hide: new Set(), virtual: false });
    const hadSheet = document.adoptedStyleSheets.includes(this.sheet);
    if (hadSheet) {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (s) => s !== this.sheet,
      );
    }
    if (hadMarks || hadSheet) {
      bumpDiagCounter("sheetClears");
      recordDiag("sheet:clear", { hadMarks, hadSheet });
    }
  }
}
