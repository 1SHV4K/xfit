import {
  bookmarkSchema,
  identitySchema,
  UNCATEGORIZED_ID,
  type Bookmark,
} from "@xbm/shared";
import { categories } from "../types/category";
import samples from "../../../../tests/fixtures/sample-bookmarks.json";
import { normalizePostUrl, extractPostId } from "../utils/post-url";
import { Database, StorageError } from "./database";
export const legacyKeys = [
  "phase0.library.v2",
  "phase0.test-library.v1",
  "phase0.fixture.v2",
];
export async function initialize(
  db: Database,
  read: () => Promise<Record<string, unknown>>,
  fixture = false,
) {
  const marker = "legacy-v1";
  const done = await db.metadata.get(marker);
  if (done) return identitySchema.parse(done.identity);
  const source = await read();
  const v2 = fixture ? legacyKeys[2]! : legacyKeys[0]!;
  const old = Object.hasOwn(source, v2)
    ? source[v2]
    : fixture
      ? undefined
      : source[legacyKeys[1]!];
  const rows =
    old === undefined
      ? fixture
        ? samples.map((s, i) => ({
            ...s,
            postId: extractPostId(s.url),
            discoveredAt: i,
            source: "fixture",
          }))
        : []
      : old;
  if (!Array.isArray(rows))
    throw new StorageError(
      "MIGRATION_FAILED",
      "Legacy collection must be an array. Original storage was retained.",
    );
  const now = Date.now(),
    identity = {
      installationId: crypto.randomUUID(),
      ownerId: crypto.randomUUID(),
      defaultLibraryId: crypto.randomUUID(),
      createdAt: now,
    };
  const libraryId = identity.defaultLibraryId,
    records = new Map<string, Bookmark>();
  let reassigned = 0;
  for (const [i, r] of rows.entries()) {
    try {
      if (!r || typeof r !== "object") throw Error();
      if (
        !fixture &&
        (r.source === "fixture" ||
          (!Object.hasOwn(source, v2) &&
            samples.some(
              (s) => s.url === r.url && extractPostId(s.url) === r.postId,
            )))
      )
        continue;
      const originalUrl = r.originalUrl ?? r.url,
        normalizedUrl = normalizePostUrl(originalUrl);
      if (
        extractPostId(normalizedUrl) !== r.postId ||
        (r.normalizedUrl !== undefined &&
          normalizePostUrl(r.normalizedUrl) !== normalizedUrl) ||
        (r.localOnly !== undefined && typeof r.localOnly !== "boolean")
      )
        throw Error();
      if (!Number.isSafeInteger(r.discoveredAt) || r.discoveredAt < 0)
        throw Error();
      const existing = records.get(r.postId);
      const known = categories.some((c) => c.id === r.categoryId);
      if (!known && r.categoryId != null) reassigned++;
      const row = bookmarkSchema.parse({
        libraryId,
        postId: r.postId,
        originalUrl: existing?.originalUrl ?? originalUrl,
        normalizedUrl: existing?.normalizedUrl ?? normalizedUrl,
        categoryId: known
          ? r.categoryId
          : (existing?.categoryId ?? UNCATEGORIZED_ID),
        title: r.title ?? existing?.title,
        previewPolicy:
          r.localOnly || existing?.previewPolicy === "local-only"
            ? "local-only"
            : "public-preview-allowed",
        source: r.source === "manual" ? "manual" : "migration",
        savedAt: null,
        savedOrder: -1,
        discoveredAt: Math.min(
          existing?.discoveredAt ?? Infinity,
          r.discoveredAt,
        ),
        createdAt: now,
        updatedAt: now,
      });
      records.set(row.postId, row);
    } catch {
      throw new StorageError(
        "MIGRATION_FAILED",
        `Invalid legacy bookmark at row ${i + 1}. Original storage was retained; repair the source and retry.`,
      );
    }
  }
  return db.transaction("rw", db.tables, async () => {
    const previous = await db.metadata.get(marker);
    if (previous) return identitySchema.parse(previous.identity);
    await db.libraries.add({
      id: libraryId,
      ownerId: identity.ownerId,
      name: "Local bookmarks",
      createdAt: now,
      updatedAt: now,
    });
    await db.categories.bulkAdd(
      (fixture || old !== undefined ? categories : []).map((c) => ({
        ...c,
        libraryId,
        normalizedName: c.name.toLowerCase(),
        createdAt: now,
        updatedAt: now,
      })),
    );
    await db.bookmarks.bulkAdd([...records.values()]);
    const verified = await db.bookmarks.bulkGet(
      [...records.keys()].map((id) => [libraryId, id]),
    );
    if (
      verified.some(
        (r) =>
          !r ||
          r.categoryId !== records.get(r.postId)?.categoryId ||
          r.previewPolicy !== records.get(r.postId)?.previewPolicy,
      )
    )
      throw new StorageError(
        "MIGRATION_FAILED",
        "Migrated records failed verification.",
      );
    await db.metadata.add({
      key: marker,
      identity,
      imported: records.size,
      reassigned,
    });
    return identity;
  });
}
