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
const reserved = new Set([
  "all",
  "all bookmarks",
  "uncategorized",
  ALL_BOOKMARKS_VIEW,
  UNCATEGORIZED_ID,
]);
const invalid = (message: string) => new StorageError("INVALID_INPUT", message);
export const mutates = (type: Operation["type"]) =>
  [
    "SAVE",
    "MOVE",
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
      if (mutates(q.type)) {
        Dexie.currentTransaction!.on("complete", () => libraryCounts.delete(libraryId));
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
      switch (q.type) {
        case "ACTIVE":
          return library;
        case "LIBRARIES":
          return db.libraries
            .where("ownerId")
            .equals(identity.ownerId)
            .toArray();
        case "CREATE_LIBRARY":
          return createLibrary(db, identity, q.name, q.xUsername);
        case "UPDATE_LIBRARY":
          await db.libraries.update(libraryId, {
            name: q.name,
            xUsername: q.xUsername,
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
            color: q.color ?? old?.color,
            description: q.description ?? old?.description,
            createdAt: old?.createdAt ?? now,
            updatedAt: now,
          };
          await db.categories.put(next);
          return next;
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
            source: "manual",
            ...old,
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
