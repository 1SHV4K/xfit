import Dexie from "dexie";
import type { PageQuery } from "@xbm/shared";
import { Database, StorageError } from "../database";
export function queryPage(db: Database, libraryId: string, q: PageQuery) {
  const field = q.sort.startsWith("saved") ? "savedOrder" : "discoveredAt";
  const prefix = q.categoryId ? [libraryId, q.categoryId] : [libraryId];
  const index = q.categoryId
    ? `[libraryId+categoryId+${field}+postId]`
    : `[libraryId+${field}+postId]`;
  const desc = q.sort.endsWith("newest");
  const scope = JSON.stringify([libraryId, q.categoryId ?? null, q.sort]);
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
  const lower = !desc && key ? key : [...prefix, Dexie.minKey],
    upper = desc && key ? key : [...prefix, Dexie.maxKey];
  let collection = db.bookmarks
    .where(index)
    .between(lower, upper, !key || desc, !key || !desc);
  if (desc) collection = collection.reverse();
  return collection
    .limit(q.limit + 1)
    .toArray()
    .then((found) => {
      const rows = found.slice(0, q.limit),
        last = rows.at(-1);
      return {
        rows,
        cursor:
          found.length > q.limit && last
            ? JSON.stringify([scope, last[field], last.postId])
            : null,
      };
    });
}
