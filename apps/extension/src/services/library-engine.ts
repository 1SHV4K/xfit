import Dexie from "dexie";
import { queryPage } from "../storage/repositories/bookmark-query";
import {
  categoryByName,
  categoryById,
  categoriesByLibrary,
} from "../storage/repositories/categories";
import {
  ALL_BOOKMARKS_VIEW,
  UNCATEGORIZED_ID,
  type Bookmark,
  type Category,
  type Counts,
  type Identity,
  type Operation,
} from "@xbm/shared";
import { normalizePostUrl, extractPostId } from "../utils/post-url";
import { Database, StorageError } from "../storage/database";
import { accessible, createLibrary } from "./library";
const countCaches = new WeakMap<Database, Map<string, Counts>>();
export function invalidateCounts(db: Database) { countCaches.delete(db); }
export const reserved = new Set([
  "all",
  "all bookmarks",
  "uncategorized",
  ALL_BOOKMARKS_VIEW,
  UNCATEGORIZED_ID,
]);
const invalid = (message: string) => new StorageError("INVALID_INPUT", message);
export const mutates = (type: Operation["type"]) =>
  [
    "CREATE_AND_ASSIGN",
    "REORDER",
    "SAVE",
    "MOVE",
    "NATIVE_UNSAVE",
    "REMOVE",
    "CREATE_CATEGORY",
    "RENAME_CATEGORY",
    "DELETE_CATEGORY",
    "UPDATE_LIBRARY",
    "CREATE_LIBRARY",
  ].includes(type);
export function execute(
  db: Database,
  identity: Identity,
  libraryId: string,
  q: Operation,
) {
  return db.transaction(
    mutates(q.type) ? "rw" : "r",
    [db.libraries, db.categories, db.bookmarks],
    async () => {
      const library = await accessible(db, identity, libraryId);
      let cache = countCaches.get(db);
      if (!cache) {
        cache = new Map<string, Counts>();
        countCaches.set(db, cache);
      }
      const libraryCounts = cache;
      const affectsCounts = [
        "SAVE",
        "MOVE",
        "NATIVE_UNSAVE",
        "REMOVE",
        "CREATE_CATEGORY",
        "DELETE_CATEGORY",
        "CREATE_AND_ASSIGN",
      ].includes(q.type);
      if (affectsCounts) {
        Dexie.currentTransaction!.on("complete", () =>
          libraryCounts.delete(libraryId),
        );
      }
      const categories = () => categoriesByLibrary(db, libraryId);
      const category = (id: string) => categoryById(db, libraryId, id);
      const within = (id: string) =>
        db.bookmarks.where("[libraryId+categoryId]").equals([libraryId, id]);
      async function destination(id: string | null | undefined) {
        if (!id || id === UNCATEGORIZED_ID) return UNCATEGORIZED_ID;
        await category(id);
        return id;
      }
      async function counts(list: Category[]) {
        const cached = libraryCounts.get(libraryId);
        if (cached) return structuredClone(cached);
        const pairs = await Promise.all(
          [UNCATEGORIZED_ID, ...list.map((c) => c.id)].map(
            async (id) => [id, await within(id).count()] as const,
          ),
        );
        const byCategory = Object.fromEntries(pairs);
        const uncategorized = byCategory[UNCATEGORIZED_ID]!,
          total = pairs.reduce((n, p) => n + p[1], 0);
        const result = {
          byCategory,
          uncategorized,
          total,
          custom: total - uncategorized,
        };
        libraryCounts.set(libraryId, structuredClone(result));
        return result;
      }
      const now = Date.now();
      async function writeCategory(
        q: Extract<Operation, { type: "CREATE_CATEGORY" | "RENAME_CATEGORY" }>,
      ) {
        const old =
          q.type === "RENAME_CATEGORY"
            ? await category(q.categoryId)
            : undefined;
        const normalizedName = q.name.trim().normalize("NFKC").toLowerCase();
        if (!normalizedName || reserved.has(normalizedName))
          throw invalid("Reserved or empty category name.");
        const duplicate = await categoryByName(db, libraryId, normalizedName);
        if (duplicate && duplicate.id !== old?.id)
          throw new StorageError(
            "CATEGORY_NAME_EXISTS",
            "A category already uses this name.",
          );
        const next: Category = {
          id: old?.id ?? crypto.randomUUID(),
          libraryId,
          name: q.name.trim(),
          normalizedName,
          icon: (q.icon ?? old?.icon) || undefined,
          color:
            q.type === "RENAME_CATEGORY" && q.clearColor
              ? undefined
              : (q.color ?? old?.color),
          sortOrder: old
            ? old.sortOrder
            : ((await categories()).at(-1)?.sortOrder ?? -1) + 1,
          description: q.description ?? old?.description,
          createdAt: old?.createdAt ?? now,
          updatedAt: now,
        };
        await db.categories.put(next);
        return next;
      }
      async function saveBookmark(q: Extract<Operation, { type: "SAVE" }>) {
        let normalizedUrl;
        try {
          normalizedUrl = normalizePostUrl(q.url);
        } catch {
          throw invalid("Enter an HTTPS X post permalink.");
        }
        const postId = extractPostId(normalizedUrl),
          old = await db.bookmarks.get([libraryId, postId]);
        const categoryId =
          q.categoryId === undefined && old
            ? old.categoryId
            : await destination(q.categoryId);
        const row: Bookmark = {
          libraryId,
          postId,
          originalUrl: q.url.trim(),
          normalizedUrl,
          discoveredAt: now,
          createdAt: now,
          savedAt: null,
          savedOrder: -1,
          ...old,
          source: q.native ? old?.source ?? "supported-interaction"
            : old?.source === "supported-interaction" ? "manual" : old?.source ?? "manual",
          title: q.title ?? old?.title,
          categoryId,
          updatedAt: now,
          previewPolicy:
            q.localOnly || old?.previewPolicy === "local-only"
              ? "local-only"
              : "public-preview-allowed",
        };
        await db.bookmarks.put(row);
        return row;
      }
      switch (q.type) {
        case "RESTORE_ROWS":
        case "ASSIGNMENTS": {
          const records = await db.bookmarks.bulkGet(
            q.postIds.map((id) => [libraryId, id]),
          );
          if (q.type === "RESTORE_ROWS") return records.filter((r): r is Bookmark => !!r);
          return Object.fromEntries(
            records.flatMap((row) =>
              row ? [[row.postId, row.categoryId]] : [],
            ),
          );
        }
        case "CREATE_AND_ASSIGN": {
          const category = await writeCategory({
            ...q,
            type: "CREATE_CATEGORY",
          });
          return saveBookmark({ ...q, type: "SAVE", categoryId: category.id });
        }
        case "REORDER": {
          const current = await categories();
          const positions = new Map(q.ids.map((id, index) => [id, index]));
          if (
            positions.size !== q.ids.length ||
            current.length !== positions.size ||
            current.some((c) => !positions.has(c.id))
          )
            throw invalid("Category list changed. Review the order and retry.");
          await db.categories.bulkPut(
            current.map((c) => ({
              ...c,
              sortOrder: positions.get(c.id)!,
              updatedAt: now,
            })),
          );
          return null;
        }
        case "ACTIVE":
          return library;
        case "LIBRARIES":
          return db.libraries
            .where("ownerId")
            .equals(identity.ownerId)
            .toArray();
        case "CREATE_LIBRARY":
          return createLibrary(db, identity, q.name);
        case "UPDATE_LIBRARY":
          await db.libraries.update(libraryId, {
            name: q.name,
            updatedAt: now,
          });
          return db.libraries.get(libraryId);
        case "CATEGORIES":
          return categories();
        case "COUNTS":
          return counts(await categories());
        case "VIEW": {
          const list = await categories();
          const bookmarks =
            q.categoryId === ALL_BOOKMARKS_VIEW
              ? []
              : await within(q.categoryId).toArray();
          return {
            libraryId,
            categories: list,
            counts: await counts(list),
            bookmarks,
          };
        }
        case "PAGE":
          return queryPage(db, libraryId, q);
        case "GET":
          return (await db.bookmarks.get([libraryId, q.postId])) ?? null;
        case "CREATE_CATEGORY":
        case "RENAME_CATEGORY": {
          return writeCategory(q);
        }
        case "DELETE_CATEGORY":
          await category(q.categoryId);
          await within(q.categoryId).modify({
            categoryId: UNCATEGORIZED_ID,
            updatedAt: now,
          });
          await db.categories.delete([libraryId, q.categoryId]);
          return null;
        case "SAVE": {
          return saveBookmark(q);
        }
        case "NATIVE_UNSAVE": {
          const key: [string, string] = [libraryId, q.postId];
          const row = await db.bookmarks.get(key);
          if (row?.source !== "supported-interaction") return false;
          await db.bookmarks.delete(key);
          return true;
        }
        case "MOVE":
        case "REMOVE": {
          const key: [string, string] = [libraryId, q.postId];
          if (!(await db.bookmarks.get(key)))
            throw new StorageError(
              "BOOKMARK_NOT_FOUND",
              "Bookmark is no longer in this library.",
            );
          if (q.type === "REMOVE") await db.bookmarks.delete(key);
          else
            await db.bookmarks.update(key, {
              categoryId: await destination(q.categoryId),
              updatedAt: now,
            });
          return null;
        }
      }
    },
  );
}
