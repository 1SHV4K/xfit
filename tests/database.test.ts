import "fake-indexeddb/auto";
import { beforeEach, afterEach, expect, it } from "vitest";
import { Database, failure } from "../apps/extension/src/storage/database";
import { initialize } from "../apps/extension/src/storage/migration";
import { exportBackup, restoreBackup, preferences } from "../apps/extension/src/services/backup";
import { bindAccount, linkLibrary } from "../apps/extension/src/services/library";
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
  identity = await initialize(db, async () => ({ "phase0.library.v2": [] }));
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

it("creates and assigns atomically, preserving the original reference across concurrent requests", async () => {
  await run({
    type: "SAVE",
    url: url("801"),
    localOnly: true,
    title: "Original",
  });
  const create = {
    type: "CREATE_AND_ASSIGN" as const,
    libraryId: lib,
    url: "https://x.com/person/status/801",
    name: "動画",
    color: "#3978bc",
  };
  const attempts = await Promise.allSettled([run(create), run(create)]);
  expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
  const category = await db.categories
    .where("[libraryId+normalizedName]")
    .equals([lib, "動画"])
    .first();
  expect(await db.bookmarks.get([lib, "801"])).toMatchObject({
    originalUrl: url("801"),
    categoryId: category!.id,
    title: "Original",
    previewPolicy: "local-only",
  });
  await expect(
    run({ ...create, url: "invalid", name: "Rollback" }),
  ).rejects.toThrow();
  expect(
    await db.categories
      .where("[libraryId+normalizedName]")
      .equals([lib, "rollback"])
      .count(),
  ).toBe(0);
  expect(await run({ type: "ASSIGNMENTS", postIds: ["801", "802"] })).toEqual({
    "801": category!.id,
  });
});
it("persists ordering, clears colors and rejects stale reorders", async () => {
  const ids = ["startups", "ai", "programming"];
  await run({ type: "REORDER", ids });
  await run({
    type: "RENAME_CATEGORY",
    categoryId: "ai",
    name: "Ideas",
    color: "#3978bc",
  });
  await run({
    type: "RENAME_CATEGORY",
    categoryId: "ai",
    name: "Ideas",
    clearColor: true,
  });
  await run({ type: "CREATE_CATEGORY", name: "Last" });
  await expect(run({ type: "REORDER", ids })).rejects.toThrow();
  db.close();
  await db.open();
  const categories = (await run({ type: "CATEGORIES" })) as {
    name: string;
    color?: string;
  }[];
  expect(categories.map((c) => c.name)).toEqual([
    "Startups",
    "Ideas",
    "Programming",
    "Last",
  ]);
  expect(categories[1]?.color).toBeUndefined();
});
it("leaves a fresh install empty and allows its first assignment in one operation", async () => {
  const fresh = new Database("fresh-" + crypto.randomUUID());
  try {
    const owner = await initialize(fresh, async () => ({})),
      id = owner.defaultLibraryId;
    expect(await fresh.categories.count()).toBe(0);
    await execute(fresh, owner, id, {
      type: "CREATE_AND_ASSIGN",
      libraryId: id,
      name: "Anime",
      url: url("999"),
    });
    expect(await fresh.categories.count()).toBe(1);
    expect(await fresh.bookmarks.count()).toBe(1);
  } finally {
    await fresh.delete();
  }
});

it("keeps create-and-assign, ordering and lookup independent across two library bindings", async () => {
  await bindAccount(db, identity, "alice", true, false);
  const other = await bindAccount(db, identity, "bob", true, false);
  for (const id of [lib, other])
    await run(
      {
        type: "CREATE_AND_ASSIGN",
        libraryId: id,
        name: "Shared name",
        url: url("908"),
        color: id === lib ? "#3978bc" : "#308458",
      },
      id,
    );
  const a = await db.bookmarks.get([lib, "908"]),
    b = await db.bookmarks.get([other, "908"]);
  expect(a!.categoryId).not.toBe(b!.categoryId);
  await expect(
    run(
      {
        type: "RENAME_CATEGORY",
        categoryId: a!.categoryId,
        name: "Wrong library",
      },
      other,
    ),
  ).rejects.toThrow();
  await expect(
    run({ type: "REORDER", ids: [a!.categoryId] }, other),
  ).rejects.toThrow();
  expect(await run({ type: "ASSIGNMENTS", postIds: ["908"] }, other)).toEqual({
    "908": b!.categoryId,
  });
});

it("searches only local library metadata with Unicode normalization, indexed scope and query-specific cursors", async () => {
  const category = (await run({ type: "CREATE_CATEGORY", name: "動画" })) as {
    id: string;
  };
  for (let i = 1; i <= 45; i++)
    await run({
      type: "SAVE",
      categoryId: category.id,
      url: url(String(i)),
      title: i % 2 ? "ＴＥＳＴ" : "Other",
    });
  const other = await bindAccount(db, identity, "alice", true, false);
  expect(other).toBe(lib);
  const separate = await bindAccount(db, identity, "bob", true, false);
  await run({ type: "SAVE", url: url("9999"), title: "Test" }, separate);
  const read = (search: string, cursor?: string) =>
    run({
      type: "PAGE",
      sort: "discovered-oldest",
      limit: 10,
      search,
      categoryId: category.id,
      cursor,
    }) as Promise<{ rows: { postId: string }[]; cursor: string | null }>;
  let cursor: string | undefined;
  const ids: string[] = [];
  do {
    const page = await read("test", cursor);
    ids.push(...page.rows.map((b) => b.postId));
    cursor = page.cursor ?? undefined;
  } while (cursor);
  expect(new Set(ids).size).toBe(23);
  expect(ids).toHaveLength(23);
  expect(ids).not.toContain("9999");
  const first = await read("動画");
  expect(first.rows).toHaveLength(10);
  await expect(read("other", first.cursor!)).rejects.toThrow();
  expect((await read("@PERSON")).rows).toHaveLength(10);
  expect((await read("no-such-data")).rows).toEqual([]);
  expect((await read("person/status/45")).rows.map((b) => b.postId)).toEqual([
    "45",
  ]);
});

it("yields sparse searches between bounded transactions and resumes without losing the last match", async () => {
  await save("1");
  const template = (await db.bookmarks.get([lib, "1"]))!;
  await db.bookmarks.bulkPut(
    Array.from({ length: 1100 }, (_, i) => ({
      ...template,
      postId: String(i + 1),
      discoveredAt: i,
      title: i === 1099 ? "needle" : "hay",
    })),
  );
  const query = {
    type: "PAGE" as const,
    sort: "discovered-oldest" as const,
    limit: 30,
    search: "needle",
    boundedScan: true,
  };
  const first = (await run(query)) as { rows: unknown[]; cursor: string };
  expect(first.rows).toEqual([]);
  expect(first.cursor).toBeTruthy();
  const last = (await run({ ...query, cursor: first.cursor })) as {
    rows: { postId: string }[];
    cursor: string | null;
  };
  expect(last.rows.map((r) => r.postId)).toEqual(["1100"]);
  expect(last.cursor).toBeNull();
});

const request = (json:string, target:string|null=null) => ({
  type:"RESTORE" as const, json, target, preferences:true,
});
it("round trips selected libraries without credentials, consent or automatic account links", async () => {
  await linkLibrary(db,identity,lib,"Alice");
  await run({type:"CREATE_AND_ASSIGN",libraryId:lib,name:"Learning",icon:"📚",color:"#112233",
    localOnly:true,title:"private note",url:url("123")+"&token=secret"});
  const second = await run({type:"CREATE_LIBRARY",name:"Other"}) as {id:string};
  await db.settings.put({key:"preferences",value:'{"picker":false,"appearance":"dark"}'});
  const json = await exportBackup(db,identity,[lib,second.id]);
  expect(json).not.toMatch(/secret|private note|ownerId|installationId|rich\./);
  await db.settings.delete("preferences");
  const q = request(json);
  const {token,summaries} = await restoreBackup(db,identity,q);
  expect(summaries).toHaveLength(2);
  expect(await db.libraries.count()).toBe(2);
  const {changed} = await restoreBackup(db,identity,{...q,confirmation:token});
  expect(changed).toHaveLength(2);
  expect(await preferences(db)).toEqual({picker:false,appearance:"dark"});
  const row = await db.bookmarks.get([changed[0]!, "123"]);
  expect(row?.previewPolicy).toBe("local-only");
  expect(await db.categories.get([changed[0]!,row!.categoryId])).toMatchObject({icon:"📚",color:"#112233",name:"Learning"});
  expect(await bindAccount(db,identity,"alice",false,false)).toBe(lib);
  await expect(linkLibrary(db,identity,changed[0]!,"alice")).rejects.toThrow();
  await expect(linkLibrary(db,identity,changed[0]!,"bob")).rejects.toThrow();
  const repeat = await restoreBackup(db,identity,q);
  expect(repeat.summaries.every(s=>s.skipped)).toBe(true);
  expect((await restoreBackup(db,identity,{...q,confirmation:repeat.token})).changed).toEqual([]);
  expect(await db.libraries.count()).toBe(4);
});
it("rejects malformed, mismatched, repeated or dangling records before a write", async () => {
  await save("123","ai");
  const json = await exportBackup(db,identity,[lib]);
  for (const change of [
    (b:any)=>b.version++, (b:any)=>b.password="wrong",
    (b:any)=>b.libraries[0].bookmarks[0].postId="124",
    (b:any)=>b.libraries[0].bookmarks[0].categoryId="absent",
    (b:any)=>b.libraries[0].bookmarks.push(b.libraries[0].bookmarks[0]),
    (b:any)=>b.libraries[0].bookmarks[0].normalizedUrl+="?token=secret",
    (b:any)=>b.libraries[0].categories[1].name=b.libraries[0].categories[0].name.toUpperCase(),
  ]) {
    const b=JSON.parse(json); change(b);
    await expect(restoreBackup(db,identity,request(JSON.stringify(b)))).rejects.toMatchObject({code:"INVALID_BACKUP"});
  }
  await expect(restoreBackup(db,identity,request("{"))).rejects.toThrow();
  expect(await db.libraries.count()).toBe(1);
});
it("keeps local assignments, checks stale previews, invalidates counts and prevents cross-account merge",async()=>{
  await save("123","ai");
  await save("124","ai");
  const q=request(await exportBackup(db,identity,[lib]),lib);
  await run({type:"MOVE",postId:"123",categoryId:null});
  await run({type:"REMOVE",postId:"124"});
  const preview=await restoreBackup(db,identity,q);
  expect(preview.summaries[0]).toMatchObject({duplicates:1,conflicts:1});
  await save("125");
  await expect(restoreBackup(db,identity,{...q,confirmation:preview.token})).rejects.toThrow(/changed/);
  const {token}=await restoreBackup(db,identity,q);
  expect(await run({type:"COUNTS"})).toMatchObject({total:2});
  await restoreBackup(db,identity,{...q,confirmation:token});
  expect(await run({type:"COUNTS"})).toMatchObject({total:3});
  expect(await db.bookmarks.get([lib,"123"])).toMatchObject({categoryId:unc});
  await linkLibrary(db,identity,lib,"bob");
  await expect(restoreBackup(db,identity,q)).rejects.toThrow(/account/);
});
it("rolls back libraries, categories, receipts and preferences on interrupted writes",async()=>{
  await save("123","ai");
  const q=request(await exportBackup(db,identity,[lib]));
  const {token}=await restoreBackup(db,identity,q);
  db.bookmarks.hook("creating",()=>{throw Error("Interrupted");});
  await expect(restoreBackup(db,identity,{...q,confirmation:token})).rejects.toThrow();
  expect(await db.libraries.count()).toBe(1);
  expect(await db.categories.count()).toBe(3);
  expect(await db.settings.count()).toBe(0);
  expect(await db.bookmarks.count()).toBe(1);
});
