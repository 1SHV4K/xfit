import { Database, StorageError } from "../database";
export const categoriesByLibrary = async (db: Database, libraryId: string) => {
  const rows = await db.categories
    .where("libraryId")
    .equals(libraryId)
    .toArray();
  const order = ["programming", "ai", "startups"];
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : 3);
  return rows.sort(
    (a, b) =>
      (a.sortOrder ?? -1) - (b.sortOrder ?? -1) ||
      rank(a.id) - rank(b.id) ||
      a.createdAt - b.createdAt ||
      a.id.localeCompare(b.id),
  );
};

export async function categoryById(
  db: Database,
  libraryId: string,
  id: string,
) {
  const c = await db.categories.get([libraryId, id]);
  if (!c)
    throw new StorageError(
      "CATEGORY_NOT_FOUND",
      "Category is unavailable in this library.",
    );
  return c;
}

export function categoryByName(db: Database, libraryId: string, name: string) {
  return db.categories
    .where("[libraryId+normalizedName]")
    .equals([libraryId, name.trim().normalize("NFKC").toLowerCase()])
    .first();
}
