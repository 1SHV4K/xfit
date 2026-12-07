// The authenticated History sample uses vertical translations on absolute
// single-post cells inside one relative list with a measured minimum height.
export function virtualCell(article: HTMLElement, feed: HTMLElement | null) {
  for (
    let el = article.parentElement;
    el && feed?.contains(el) && el !== feed;
    el = el.parentElement
  ) {
    if (el.childElementCount !== 1) break;
    const style = getComputedStyle(el);
    if (style.position !== "absolute") continue;
    const list = el.parentElement;
    if (!list || !feed.contains(list) || style.transform === "none") break;
    const matrix = new DOMMatrixReadOnly(style.transform);
    const parent = getComputedStyle(list);
    if (
      !matrix.is2D ||
      matrix.a !== 1 ||
      matrix.b ||
      matrix.c ||
      matrix.d !== 1 ||
      matrix.e ||
      parent.position !== "relative" ||
      !(parseFloat(parent.minHeight) > 0)
    )
      break;
    return { cell: el, list };
  }
  return null;
}

// Disable our stylesheet while measuring so every rescan sees X's latest
// geometry. React can continue updating its own inline transforms and heights.
export class VirtualPresentation {
  private readonly attribute = "data-xbm-" + crypto.randomUUID();
  private readonly sheet = new CSSStyleSheet();
  private readonly marked = new Set<HTMLElement>();
  constructor() {
    const attr = this.attribute;
    this.sheet.replaceSync(`[${attr}="hidden"] {display:none!important}
      [${attr}="list"] { min-height:0!important; height:auto!important; overflow:clip!important }
      [${attr}="cell"] { position:relative!important; transform:none!important; inset:auto!important }`);
  }
  measure() {
    this.sheet.disabled = true;
  }
  apply(
    list: HTMLElement | null,
    cells: HTMLElement[],
    hidden: Set<HTMLElement>,
  ) {
    const next = new Set<HTMLElement>([...cells, ...hidden]);
    if (list) next.add(list);
    for (const el of this.marked)
      if (!next.has(el)) {
        el.removeAttribute(this.attribute);
        this.marked.delete(el);
      }
    for (const el of next) {
      const value = hidden.has(el) ? "hidden" : el === list ? "list" : "cell";
      if (el.getAttribute(this.attribute) !== value)
        el.setAttribute(this.attribute, value);
      this.marked.add(el);
    }
    if (next.size && !document.adoptedStyleSheets.includes(this.sheet))
      document.adoptedStyleSheets.push(this.sheet);
    this.sheet.disabled = false;
  }
  clear() {
    for (const el of this.marked) el.removeAttribute(this.attribute);
    this.marked.clear();
    if (document.adoptedStyleSheets.includes(this.sheet))
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (s) => s !== this.sheet,
      );
  }
}
