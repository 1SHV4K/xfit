import Dexie, { type Table } from "dexie";
import type { Library, Category, Bookmark, Identity } from "@xbm/shared";
export class Database extends Dexie {
  libraries!: Table<Library, string>;
  categories!: Table<Category, [string, string]>;
  bookmarks!: Table<Bookmark, [string, string]>;
  settings!: Table<{ key: string; value: string }, string>;
  metadata!: Table<
    { key: string; identity: Identity; imported: number; reassigned: number },
    string
  >;
  constructor(name = "XBookmarkManager") {
    super(name);
    this.version(1).stores({
      libraries: "id,ownerId",
      categories: "[libraryId+id],&[libraryId+normalizedName]",
      bookmarks:
        "[libraryId+postId],[libraryId+categoryId],[libraryId+discoveredAt+postId],[libraryId+categoryId+discoveredAt+postId],[libraryId+savedOrder+postId],[libraryId+categoryId+savedOrder+postId]",
      settings: "key",
      metadata: "key",
    });
  }
}
export class StorageError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function failure(error: unknown) {
  if (error instanceof StorageError)
    return { code: error.code, message: error.message };
  if (error instanceof Error && error.name === "QuotaExceededError")
    return {
      code: "STORAGE_QUOTA_EXCEEDED",
      message: "Local database quota exceeded. The operation was rolled back.",
    };
  return {
    code: "DATABASE_UNAVAILABLE",
    message: "Local database operation failed. Retry in the extension.",
  };
}
