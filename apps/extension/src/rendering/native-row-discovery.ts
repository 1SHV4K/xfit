export type PostIdentity = { postId: string };
import { extractPostId } from "../utils/post-url";
import { inspectPrimary } from "./native-post-identity";

export function discoverRows(
  column: HTMLElement | null,
  assigned: PostIdentity[],
) {
  const ids = new Set(assigned.map((row) => row.postId));
  const candidates = [
    ...(column?.querySelectorAll<HTMLElement>("article") ?? []),
  ].filter(
    (el) =>
      el.isConnected &&
      !el.parentElement?.closest("article") &&
      !el.closest('aside,nav,[hidden],[aria-hidden="true"]'),
  );
  return candidates.map((article) => {
    const { ref, reason } = inspectPrimary(article);
    const id = ref && extractPostId(ref.url);
    return {
      article,
      id,
      identityReason: reason,
      resolved: !!id,
      match: id && ids.has(id) ? id : null,
      videos: article.querySelectorAll("video").length,
    };
  });
}

// Walk from each discovered article toward the validated boundary. Only own
// the outermost single-child shell; multi-child ancestors remain site-owned.
export function rowBoundary(article: HTMLElement, feed: HTMLElement | null) {
  if (!feed?.isConnected || !feed.contains(article))
    return { reason: "outside validated feed", node: null };
  let node = article;
  let shared = false;
  for (let el: HTMLElement | null = article; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (["absolute", "fixed", "sticky"].includes(style.position))
      return {
        reason: "positioned " + style.position + " row or ancestor",
        node: null,
      };
    if (style.transform !== "none")
      return { reason: "transformed row or ancestor", node: null };
    if (
      (shared || (el === feed && el !== article)) &&
      (parseFloat(style.minHeight) > 0 ||
        (!!el.style.height && el.style.height !== "auto"))
    )
      return { reason: "shared ancestor reserves height", node: null };
    if (el === feed) break;
    if (el.parentElement === feed || el.parentElement?.childElementCount !== 1)
      shared = true;
    if (!shared && el.parentElement) node = el.parentElement;
  }
  return { reason: null, node };
}

// Changes inside the shadow roots cannot affect the primary permalink. Adding
// a control host to an article must not schedule another identity scan.
export function relevantRowMutation(record: MutationRecord) {
  const target = record.target;
  if (!(target instanceof Element) || target.closest("x-bookmark-action,x-bookmark-library")) return false;
  if (record.type === "attributes") return true;
  return [...record.addedNodes, ...record.removedNodes].some(node =>
    node instanceof Element && !node.matches("x-bookmark-action,x-bookmark-library"));
}
