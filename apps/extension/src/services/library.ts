import type { Identity, Library } from "@xbm/shared";
import { Database, StorageError } from "../storage/database";
export async function accessible(db: Database, identity: Identity, id: string) {
  const library = await db.libraries.get(id);
  if (!library)
    throw new StorageError("LIBRARY_NOT_FOUND", "Local library not found.");
  if (library.ownerId !== identity.ownerId)
    throw new StorageError(
      "ACCESS_DENIED",
      "Library belongs to another owner.",
    );
  return library;
}
export async function createLibrary(
  db: Database,
  identity: Identity,
  name: string,
  xUsername?: string,
) {
  const now = Date.now();
  const library: Library = {
    id: crypto.randomUUID(),
    ownerId: identity.ownerId,
    name,
    xUsername,
    createdAt: now,
    updatedAt: now,
  };
  await db.libraries.add(library);
  return library;
}
export async function bindAccount(
  db: Database,
  identity: Identity,
  account: string | null,
  confirm: boolean,
  fixture: boolean,
) {
  if (!account)
    throw new StorageError(
      "ACCOUNT_UNAVAILABLE",
      "Identify the active X account before opening a local library.",
    );
  const key = "account." + account.toLowerCase();
  return db.transaction(
    "rw",
    db.settings,
    db.libraries,
    db.bookmarks,
    async () => {
      const binding = await db.settings.get(key);
      if (binding) return (await accessible(db, identity, binding.value)).id;
      const claimed = await db.settings.get("default.bound");
      if (
        !confirm &&
        !fixture &&
        (claimed ||
          (await db.bookmarks
            .where("libraryId")
            .equals(identity.defaultLibraryId)
            .count()))
      )
        throw new StorageError(
          "CONFIRM_LIBRARY",
          claimed
            ? `Confirm a separate local library for @${account}.`
            : `Confirm that the existing local library belongs with @${account}.`,
        );
      const id = claimed
        ? (await createLibrary(db, identity, "Local bookmarks", account)).id
        : identity.defaultLibraryId;
      await db.settings.bulkPut([
        { key, value: id },
        { key: "default.bound", value: "yes" },
      ]);
      return id;
    },
  );
}
