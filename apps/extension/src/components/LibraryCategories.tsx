import { createContext, useContext } from "react";
import type { Category, Counts } from "@xbm/shared";
export const LibraryCategories = createContext<{
  categories: Category[];
  counts: Counts;
}>({
  categories: [],
  counts: { byCategory: {}, total: 0, uncategorized: 0, custom: 0 },
});
export function useCategories() {
  const { categories, counts } = useContext(LibraryCategories);
  return {
    categories,
    counts,
    categoryName: (id: string | null) =>
      categories.find((c) => c.id === id)?.name ?? "Uncategorized",
  };
}
