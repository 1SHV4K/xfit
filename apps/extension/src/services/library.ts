import { categories as defaults } from "../types/category";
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
    db.categories,
    async () => {
      const binding = await db.settings.get(key);
      if (binding) return (await accessible(db, identity, binding.value)).id;
      const original = await accessible(db, identity, identity.defaultLibraryId);
      const claimed = await db.settings.get("default.bound") ||
        (original.xUsername && original.xUsername.toLowerCase() !== account.toLowerCase()) ||
        (await db.settings.where("key").startsWith("account.").toArray())
          .some(row => row.value === original.id);
      const rows = await db.categories.where("libraryId").equals(original.id).toArray();
      const customized = original.updatedAt !== original.createdAt || (rows.length > 0 && rows.length !== defaults.length) ||
        rows.some(row => row.updatedAt !== original.createdAt ||
          !defaults.some(c => c.id === row.id && c.name === row.name));
      if (
        !confirm &&
        !fixture &&
        (claimed || customized ||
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

export async function linkLibrary(db: Database, identity: Identity, id: string, account: string) {
  const handle = account.toLowerCase();
  return db.transaction("rw", db.settings, db.libraries, async () => {
    const library = await accessible(db, identity, id);
    const bindings = await db.settings.where("key").startsWith("account.").toArray();
    if (bindings.some(row => row.key === "account."+handle || row.value === id) ||
        (library.xUsername && library.xUsername.toLowerCase() !== handle))
      throw new StorageError("ACCOUNT_CONFLICT", "This account or library already has a different association.");
    await db.settings.add({key:"account."+handle, value:id});
    if (id === identity.defaultLibraryId)
      await db.settings.put({key:"default.bound", value:"yes"});
    await db.libraries.update(id, {xUsername:handle, updatedAt:Date.now()});
  });
}
