import { extractPostId } from "../utils/post-url";
import { inspectPrimary } from "./native-post-identity";

export function discoverRows(
  column: HTMLElement | null,
) {
  const candidates = [
    ...(column?.querySelectorAll<HTMLElement>("article") ?? []),
  ].filter(
    (el) =>
      el.isConnected &&
      !el.parentElement?.closest("article") &&
      !el.closest('aside,nav,[hidden],[aria-hidden="true"]'),
  );
  return candidates.map((article) => {
    const { ref } = inspectPrimary(article);
    const id = ref && extractPostId(ref.url);
    return { article, id };
  });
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
