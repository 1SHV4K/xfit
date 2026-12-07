import "fake-indexeddb/auto";
import { beforeEach, afterEach, expect, it } from "vitest";
import { Database, failure } from "../apps/extension/src/storage/database";
import { initialize } from "../apps/extension/src/storage/migration";
import { bindAccount } from "../apps/extension/src/services/library";
import { execute } from "../apps/extension/src/services/library-engine";
import {
  operation,
  envelope,
  UNCATEGORIZED_ID as unc,
  type Identity,
  type Operation,
} from "../packages/shared/src";
let db: Database, identity: Identity, lib: string;
beforeEach(async () => {
  db = new Database("test-" + crypto.randomUUID());
  identity = await initialize(db, async () => ({}));
  lib = identity.defaultLibraryId;
});
afterEach(() => db.delete());
const run = (q: Operation, id = lib) => execute(db, identity, id, q);
const url = (id: string) => "https://twitter.com/person/status/" + id + "?s=20";
const save = (id: string, categoryId?: string) =>
  run({ type: "SAVE", url: url(id), categoryId });
it("persists one guest identity and default library across connections", async () => {
  db.close();
  await db.open();
  expect(
    await initialize(db, async () => {
      throw Error("should not reread");
    }),
  ).toEqual(identity);
  expect(await db.libraries.count()).toBe(1);
});
it("isolates independent libraries, owners and account bindings", async () => {
  await bindAccount(db, identity, "alice", false, false);
  await save("88", "ai");
  await expect(
    bindAccount(db, identity, "bob", false, false),
  ).rejects.toMatchObject({ code: "CONFIRM_LIBRARY" });
  const second = await bindAccount(db, identity, "bob", true, false);
  expect(second).not.toBe(lib);
  await run({ type: "SAVE", url: url("88") }, second);
  expect(await db.bookmarks.count()).toBe(2);
  await expect(
    run({ type: "MOVE", postId: "88", categoryId: "ai" }, second),
  ).rejects.toMatchObject({ code: "CATEGORY_NOT_FOUND" });
  await expect(
    execute(db, { ...identity, ownerId: "another" }, lib, { type: "COUNTS" }),
  ).rejects.toMatchObject({ code: "ACCESS_DENIED" });
  await expect(run({ type: "COUNTS" }, "absent")).rejects.toMatchObject({
    code: "LIBRARY_NOT_FOUND",
  });
  await expect(bindAccount(db, identity, null, false, false)).rejects.toThrow();
});
it("rejects duplicate and reserved names and preserves associations on rename", async () => {
  const results = await Promise.allSettled(
    ["Ideas", "iDEAS"].map((name) => run({ type: "CREATE_CATEGORY", name })),
  );
  expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const cat = await db.categories
    .where("[libraryId+normalizedName]")
    .equals([lib, "ideas"])
    .first();
  await save("300", cat!.id);
  await run({ type: "RENAME_CATEGORY", categoryId: cat!.id, name: "Notes" });
  expect((await db.bookmarks.get([lib, "300"]))?.categoryId).toBe(cat!.id);
  for (const name of ["", "All Bookmarks", "__uncategorized__"])
    await expect(run({ type: "CREATE_CATEGORY", name })).rejects.toThrow();
  await run({ type: "DELETE_CATEGORY", categoryId: cat!.id });
  expect((await db.bookmarks.get([lib, "300"]))?.categoryId).toBe(unc);
});
it("preserves large IDs, URLs, earliest discovery and local-only through resave and move", async () => {
  const id = "19000000000000001234";
  await run({ type: "SAVE", url: url(id), categoryId: "ai", localOnly: true });
  const original = await db.bookmarks.get([lib, id]);
  await Promise.all(Array.from({ length: 8 }, () => save(id)));
  expect(await db.bookmarks.count()).toBe(1);
  await expect(
    run({ type: "MOVE", postId: id, categoryId: "bad" }),
  ).rejects.toThrow();
  expect(await db.bookmarks.get([lib, id])).toMatchObject({
    categoryId: "ai",
    previewPolicy: "local-only",
    savedAt: null,
    discoveredAt: original!.discoveredAt,
    originalUrl: url(id),
  });
  await run({ type: "MOVE", postId: id, categoryId: null });
  expect(await run({ type: "COUNTS" })).toMatchObject({
    total: 1,
    uncategorized: 1,
    custom: 0,
  });
  await run({ type: "REMOVE", postId: id });
  expect(await db.bookmarks.count()).toBe(0);
});
it("rolls back reassignment if category deletion fails", async () => {
  await save("200", "ai");
  db.categories.hook("deleting", () => {
    throw Error("injected");
  });
  await expect(
    run({ type: "DELETE_CATEGORY", categoryId: "ai" }),
  ).rejects.toThrow("injected");
  expect((await db.bookmarks.get([lib, "200"]))?.categoryId).toBe("ai");
});
it("imports once, checks original input, deduplicates and reports invalid records before commit", async () => {
  const temp = new Database(db.name + "-migration");
  const row = {
    postId: "999",
    originalUrl: url("999"),
    categoryId: "ai",
    discoveredAt: 5,
  };
  const source = {
    "phase0.library.v2": [
      row,
      { ...row, localOnly: true, discoveredAt: 2 },
      { ...row, postId: "wrong" },
    ],
  };
  try {
    await expect(initialize(temp, async () => source)).rejects.toMatchObject({
      code: "MIGRATION_FAILED",
    });
    expect(await temp.metadata.count()).toBe(0);
    expect(await temp.libraries.count()).toBe(0);
    source["phase0.library.v2"].pop();
    const data = {
      "phase0.library.v2": [
        ...source["phase0.library.v2"],
        { ...row, source: "fixture" },
        {
          ...row,
          postId: "123",
          originalUrl: url("123"),
          categoryId: "missing",
        },
      ],
    };
    const original = structuredClone(data);
    const ids = await Promise.all([
      initialize(temp, async () => data),
      initialize(temp, async () => data),
    ]);
    expect(ids[0]).toEqual(ids[1]);
    expect(data).toEqual(original);
    expect(await temp.bookmarks.count()).toBe(2);
    expect(
      await temp.bookmarks.get([ids[0]!.defaultLibraryId, "999"]),
    ).toMatchObject({
      categoryId: "ai",
      originalUrl: url("999"),
      previewPolicy: "local-only",
      discoveredAt: 2,
    });
    expect(
      await temp.bookmarks.get([ids[0]!.defaultLibraryId, "123"]),
    ).toMatchObject({ categoryId: unc });
  } finally {
    await temp.delete();
  }
});
it("uses exclusive compound cursors with timestamp ties and unknown save dates", async () => {
  await Promise.all(["11", "33", "22"].map((id) => save(id)));
  await db.bookmarks.toCollection().modify({ discoveredAt: 5 });
  await db.bookmarks.update([lib, "22"], { savedAt: 7, savedOrder: 7 });
  for (const [sort, expected] of [
    ["discovered-oldest", ["11", "22", "33"]],
    ["discovered-newest", ["33", "22", "11"]],
    ["saved-newest", ["22", "33", "11"]],
    ["saved-oldest", ["11", "33", "22"]],
  ] as const) {
    let cursor: string | null = null;
    const ids: string[] = [];
    do {
      const page = (await run({
        type: "PAGE",
        sort,
        categoryId: unc,
        limit: 1,
        cursor: cursor ?? undefined,
      })) as { rows: { postId: string }[]; cursor: string | null };
      ids.push(...page.rows.map((r) => r.postId));
      cursor = page.cursor;
    } while (cursor);
    expect(ids).toEqual(expected);
  }
  await expect(
    run({ type: "PAGE", limit: 2, sort: "saved-newest", cursor: "bad" }),
  ).rejects.toThrow();
});
it("validates request boundaries and returns quota errors", () => {
  for (const q of [
    { type: "PAGE", limit: 0 },
    { type: "CREATE_CATEGORY", name: " " },
    { type: "CREATE_CATEGORY", name: "x", color: "oops" },
    { type: "MOVE", postId: 998, categoryId: null },
  ])
    expect(operation.safeParse(q).success).toBe(false);
  expect(
    envelope.safeParse({
      type: "DATABASE",
      ownerId: "foreign",
      account: "a",
      operation: { type: "ACTIVE" },
    }).success,
  ).toBe(false);
  expect(failure(new DOMException("full", "QuotaExceededError")).code).toBe(
    "STORAGE_QUOTA_EXCEEDED",
  );
});
it("aborts a partial destination transaction before setting the marker and retries cleanly", async () => {
  const dest = new Database(db.name + "-abort");
  const read = async () => ({
    "phase0.test-library.v1": [
      { postId: "77", url: url("77"), categoryId: null, discoveredAt: 0 },
    ],
  });
  const fail = () => {
    throw new DOMException("full", "QuotaExceededError");
  };
  dest.metadata.hook("creating", fail);
  try {
    await expect(initialize(dest, read)).rejects.toThrow();
    expect(await dest.bookmarks.count()).toBe(0);
    expect(await dest.libraries.count()).toBe(0);
    dest.metadata.hook("creating").unsubscribe(fail);
    const restored = await initialize(dest, read);
    expect(
      await dest.bookmarks.get([restored.defaultLibraryId, "77"]),
    ).toMatchObject({ categoryId: unc, discoveredAt: 0, savedAt: null });
  } finally {
    await dest.delete();
  }
});
it("ignores the old backup when the current v2 collection is intentionally empty", async () => {
  const dest = new Database(db.name + "-empty");
  try {
    await initialize(dest, async () => ({
      "phase0.library.v2": [],
      "phase0.test-library.v1": [{ url: url("77") }],
      "phase0.fixture.v2": [{}],
    }));
    expect(await dest.bookmarks.count()).toBe(0);
  } finally {
    await dest.delete();
  }
});
