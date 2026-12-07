import { extractPostId } from "../utils/post-url";
import type { ExperimentalBookmark } from "../types/bookmark";

export type EmbedResult =
  | { status: "rendered"; markup: DocumentFragment }
  | {
      status: "unavailable";
      reason:
        "unsupported" | "inaccessible" | "unavailable" | "error" | "local-only";
    };

export async function loadPublishedPost(
  row: ExperimentalBookmark,
  signal: AbortSignal,
): Promise<EmbedResult> {
  if (row.localOnly) return { status: "unavailable", reason: "local-only" };
  const endpoint = new URL("https://publish.x.com/oembed");
  endpoint.search = new URLSearchParams({
    url: row.normalizedUrl,
    omit_script: "true",
    dnt: "true",
  }).toString();
  const response = await fetch(endpoint, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  });
  if (!response.ok)
    return {
      status: "unavailable",
      reason:
        response.status === 401 || response.status === 403
          ? "inaccessible"
          : response.status === 404 || response.status === 410
            ? "unavailable"
            : "error",
    };
  const data = await response.json();
  if (
    data.type !== "rich" ||
    typeof data.html !== "string" ||
    data.html.length > 64000 ||
    typeof data.url !== "string" ||
    extractPostId(data.url) !== row.postId
  )
    return { status: "unavailable", reason: "unsupported" };
  // Parse in an inert template. Rebuild only non-executable publisher markup;
  // no source element, attribute handler, media URL or script enters the page.
  const inert = document.createElement("template");
  inert.innerHTML = data.html;
  const quote = inert.content.firstElementChild;
  if (
    !quote?.matches("blockquote.twitter-tweet") ||
    !quote.querySelector("p") ||
    inert.content.children.length !== 1
  )
    return { status: "unavailable", reason: "unsupported" };
  const fragment = document.createDocumentFragment();
  function copy(node: Node, parent: Node): boolean {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(document.createTextNode(node.textContent ?? ""));
      return true;
    }
    if (
      !(node instanceof Element) ||
      !["blockquote", "p", "br", "a"].includes(node.localName)
    )
      return false;
    const element = document.createElement(node.localName);
    if (element instanceof HTMLAnchorElement) {
      const href = new URL(node.getAttribute("href") ?? "");
      if (href.protocol !== "https:" || href.username || href.password)
        return false;
      element.href = href.href;
      element.target = "_self";
      element.rel = "noreferrer";
    }
    for (const attr of ["lang", "dir"])
      if (node.hasAttribute(attr))
        element.setAttribute(attr, node.getAttribute(attr)!);
    parent.appendChild(element);
    return [...node.childNodes].every((child) => copy(child, element));
  }
  return copy(quote, fragment)
    ? { status: "rendered", markup: fragment }
    : { status: "unavailable", reason: "unsupported" };
}
