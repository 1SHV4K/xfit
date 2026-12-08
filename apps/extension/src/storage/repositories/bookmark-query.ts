import Dexie from "dexie";
import { UNCATEGORIZED_ID, type Bookmark, type PageQuery } from "@xbm/shared";
import { Database, StorageError } from "../database";
const fold = (text: string) => text.normalize("NFKC").toLowerCase();
export async function queryPage(db: Database, libraryId: string, q: PageQuery) {
  const field = q.sort.startsWith("saved") ? "savedOrder" : "discoveredAt";
  const prefix = q.categoryId ? [libraryId, q.categoryId] : [libraryId];
  const index = q.categoryId
    ? `[libraryId+categoryId+${field}+postId]`
    : `[libraryId+${field}+postId]`;
  const desc = q.sort.endsWith("newest");
  const term = fold(q.search?.trim() ?? "");
  const scope = JSON.stringify([
    libraryId,
    q.categoryId ?? null,
    q.sort,
    ...(term ? [term] : []),
  ]);
  let key: (string | number)[] | undefined;
  if (q.cursor) {
    try {
      const [s, t, id] = JSON.parse(q.cursor);
      if (
        s !== scope ||
        !Number.isSafeInteger(t) ||
        typeof id !== "string" ||
        !/^[1-9]\d{0,19}$/.test(id)
      )
        throw Error();
      key = [...prefix, t, id];
    } catch {
      throw new StorageError("INVALID_INPUT", "Invalid page cursor.");
    }
  }
  const matchingCategories = new Set<string>();
  if (term) {
    const cats = await db.categories
      .where("libraryId")
      .equals(libraryId)
      .toArray();
    for (const category of cats)
      if (fold(category.name).includes(term))
        matchingCategories.add(category.id);
    if ("uncategorized".includes(term))
      matchingCategories.add(UNCATEGORIZED_ID);
  }
  function matches(row: Bookmark) {
    const handle = row.normalizedUrl.split("/")[3];
    return (
      !term ||
      matchingCategories.has(row.categoryId) ||
      [
        row.title,
        row.postId,
        row.originalUrl,
        row.normalizedUrl,
        handle && handle !== "i" ? "@" + handle : undefined,
      ].some((value) => value && fold(value).includes(term))
    );
  }
  const found: Bookmark[] = [];
  const batchSize = term ? 256 : q.limit + 1;
  let scanned = 0;
  while (found.length <= q.limit) {
    const lower = !desc && key ? key : [...prefix, Dexie.minKey];
    const upper = desc && key ? key : [...prefix, Dexie.maxKey];
    const collection = db.bookmarks
      .where(index)
      .between(lower, upper, !key || desc, !key || !desc);
    const batch = await (desc ? collection.reverse() : collection)
      .limit(batchSize)
      .toArray();
    for (const row of batch) {
      if (matches(row)) found.push(row);
      if (found.length > q.limit) break;
    }
    if (batch.length < batchSize || found.length > q.limit) break;
    scanned += batch.length;
    const last = batch.at(-1)!;
    key = [...prefix, last[field], last.postId];
    // Yield long substring scans to the client between transactions. A
    // changed query or account can stop here without scanning the rest.
    if (term && q.boundedScan && scanned >= 1024)
      return {
        rows: found,
        cursor: JSON.stringify([scope, last[field], last.postId]),
      };
  }
  const rows = found.slice(0, q.limit),
    last = rows.at(-1);
  return {
    rows,
    cursor:
      found.length > q.limit && last
        ? JSON.stringify([scope, last[field], last.postId])
        : null,
  };
}
