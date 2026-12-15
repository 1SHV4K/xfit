import type { ReturnMessage } from "./category-return";
export function validMessage(value: unknown): value is ReturnMessage {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  if (typeof m.account !== "string" || !/^[a-z0-9_]{1,15}$/.test(m.account))
    return false;
  if (typeof m.entry !== "string" || !m.entry || m.entry.length > 256)
    return false;
  if (m.type === "READ_RETURN") return true;
  if (m.feed !== undefined) {
    const f = m.feed as Partial<import("./category-return").FeedState>;
    if (!f || typeof f.libraryId !== "string" || typeof f.search !== "string" ||
        f.search.length > 256 || typeof f.libraryWide !== "boolean" ||
        typeof f.postId !== "string" || !/^[1-9]\d{0,19}$/.test(f.postId) ||
        !Number.isFinite(f.offset) || !Number.isSafeInteger(f.count) || !f.count || f.count < 1 ||
        !["discovered-newest","discovered-oldest","saved-newest","saved-oldest"].includes(f.sort ?? "")) return false;
  }
  return (
    m.type === "REMEMBER_RETURN" &&
    (m.category === null ||
      (typeof m.category === "string" && m.category.length <= 128))
  );
}
