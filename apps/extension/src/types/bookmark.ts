import type { Bookmark } from "@xbm/shared";

export type CategoryBookmark = Pick<Bookmark, "postId" | "originalUrl" | "normalizedUrl" | "title"> & {
  categoryId: string | null;
  localOnly: boolean;
};
