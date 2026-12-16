import Dexie from "dexie";
import {
  backupSchema, preferencesSchema, UNCATEGORIZED_ID,
  type Backup, type Identity, type Preferences, type LocalCommand,
} from "@xbm/shared";
import { Database, StorageError } from "../storage/database";
import { categoriesByLibrary } from "../storage/repositories/categories";
import { normalizePostUrl, extractPostId } from "../utils/post-url";
import { accessible } from "./library";
import { invalidateCounts, reserved } from "./library-engine";

type Collection = Backup["libraries"][number];
type Restore = Extract<LocalCommand, {type:"RESTORE"}>;
const invalid = (message:string) => new StorageError("INVALID_BACKUP", message);
const normalize = (name:string) => name.trim().normalize("NFKC").toLowerCase();

export async function preferences(db:Database): Promise<Preferences> {
  const row = await db.settings.get("preferences");
  return row ? preferencesSchema.parse(JSON.parse(row.value)) : {picker:true, appearance:"auto"};
}

function validate(input:unknown) {
  const result = backupSchema.safeParse(input);
  if (!result.success) throw invalid("Invalid backup structure or unsupported version.");
  const ids = new Set<string>();
  for (const library of result.data.libraries) {
    if (ids.has(library.id)) throw invalid("Repeated library.");
    ids.add(library.id);
    const categories = new Set([UNCATEGORIZED_ID]);
    const names = new Set(reserved);
    for (const category of library.categories) {
      const name = normalize(category.name);
      if (categories.has(category.id) || reserved.has(category.id) || names.has(name) ||
          !name || name.length > 80)
        throw invalid("Duplicate or invalid category.");
      categories.add(category.id);
      names.add(name);
    }
    const posts = new Set<string>();
    for (const row of library.bookmarks) {
      if (!categories.has(row.categoryId) || posts.has(row.postId))
        throw invalid("Duplicate post or missing category.");
      posts.add(row.postId);
      try {
        if (normalizePostUrl(row.normalizedUrl) !== row.normalizedUrl ||
            extractPostId(row.normalizedUrl) !== row.postId) throw Error();
      } catch { throw invalid("Invalid or mismatched post permalink."); }
    }
  }
  return result.data;
}

async function snapshot(db:Database, identity:Identity, ids:string[]) {
  const accounts = await db.settings.where("key").startsWith("account.").toArray();
  const libraries: Collection[] = [];
  for (const id of ids) {
    const {name, createdAt, updatedAt, xUsername} = await accessible(db, identity, id);
    const categories = await categoriesByLibrary(db, id);
    const rows = await db.bookmarks.where("libraryId").equals(id).toArray();
    libraries.push({
      id, name, createdAt, updatedAt,
      account:accounts.find(a => a.value === id)?.key.slice(8) ?? xUsername ?? null,
      categories:categories.map(({id,name,icon,color,description,sortOrder,createdAt,updatedAt}) =>
        ({id,name,icon,color,description,sortOrder,createdAt,updatedAt})),
      bookmarks:rows.map(({postId,normalizedUrl,categoryId,previewPolicy,savedAt,savedOrder,discoveredAt,createdAt,updatedAt}) =>
        ({postId,normalizedUrl:normalizePostUrl(normalizedUrl),categoryId,previewPolicy,savedAt,savedOrder,discoveredAt,createdAt,updatedAt})),
    });
  }
  return validate({format:"x-bookmark-manager", version:1, preferences:await preferences(db), libraries});
}

export function exportBackup(db:Database, identity:Identity, ids:string[]) {
  return db.transaction("r", db.tables, async () => {
    const json = JSON.stringify(await snapshot(db, identity, ids));
    if (new Blob([json]).size > 16000000) throw invalid("Backup exceeds 16 MB. Select fewer libraries.");
    return json;
  });
}

async function digest(value:unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,"0")).join("");
}

export async function restoreBackup(db:Database, identity:Identity, request:Restore) {
  let decoded:unknown;
  try { decoded = JSON.parse(request.json); } catch { throw invalid("Cannot read this JSON file."); }
  const backup = validate(decoded);
  const {target, confirmation} = request;
  if (target && backup.libraries.length !== 1)
    throw invalid("Merge requires a single-library backup.");
  const receipts = await Promise.all(backup.libraries.map(async lib => "restored."+await digest(lib)));
  const result = await db.transaction(confirmation ? "rw" : "r", db.tables, async () => {
    const current = target ? await snapshot(db,identity,[target]) : undefined;
    const destination = current?.libraries[0];
    const previous = await db.settings.bulkGet(receipts);
    // Bind confirmation to the exact file, destination and options reviewed.
    const token = await Dexie.waitFor(digest([identity.ownerId, backup, current, previous, request.preferences,
      request.preferences && await preferences(db)]));
    if (confirmation && confirmation !== token)
      throw invalid("Library or backup changed. Preview again.");
    const summaries = [];
    const changed:string[] = [];
    for (const [i, lib] of backup.libraries.entries()) {
      if (destination && (destination.account ?? "").toLowerCase() !== (lib.account ?? "").toLowerCase())
        throw invalid("Different account associations. Restore separately instead.");
      const existing = new Map(destination?.categories.map(c => [normalize(c.name), c.id]));
      const posts = new Map(destination?.bookmarks.map(b => [b.postId,b.categoryId]));
      const mapped = new Map([[UNCATEGORIZED_ID, UNCATEGORIZED_ID]]);
      const libraryId = target ?? crypto.randomUUID();
      const additions = [];
      const start = Math.max(0,...(destination?.categories.map(c => (c.sortOrder ?? -1)+1) ?? []));
      for (const c of lib.categories) {
        const name = normalize(c.name);
        const id = existing.get(name) ?? crypto.randomUUID();
        mapped.set(c.id,id);
        if (!existing.has(name)) additions.push({...c,id,libraryId,normalizedName:name,
          sortOrder:start+additions.length});
      }
      let conflicts = 0;
      const rows = lib.bookmarks.flatMap(b => {
        const categoryId = mapped.get(b.categoryId)!;
        if (posts.has(b.postId)) {
          if (posts.get(b.postId) !== categoryId) conflicts++;
          return [];
        }
        return [{...b,libraryId,categoryId,originalUrl:b.normalizedUrl,source:"import" as const}];
      });
      if (existing.size + additions.length > 10000 || posts.size + rows.length > 100000)
        throw invalid("Merge would exceed backup record limits. Restore separately instead.");
      const skipped = !target && !!previous[i];
      summaries.push({name:lib.name,account:lib.account, categories:lib.categories.length,
        posts:lib.bookmarks.length, reused:lib.categories.length-additions.length,
        duplicates:lib.bookmarks.length-rows.length, conflicts, skipped});
      if (!confirmation || skipped) continue;
      if (!target) {
        await db.libraries.add({id:libraryId,ownerId:identity.ownerId,name:lib.name,
          createdAt:lib.createdAt,updatedAt:lib.updatedAt,xUsername:lib.account ?? undefined});
        await db.settings.add({key:receipts[i]!,value:libraryId});
      }
      await db.categories.bulkAdd(additions);
      await db.bookmarks.bulkAdd(rows);
      changed.push(libraryId);
    }
    if (confirmation && request.preferences)
      await db.settings.put({key:"preferences",value:JSON.stringify(backup.preferences)});
    return {token,summaries,preferences:backup.preferences,changed};
  });
  if (confirmation) invalidateCounts(db);
  return result;
}
