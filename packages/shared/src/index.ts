import { z } from "zod";
// MV3 forbids dynamic code. Disable Zod’s Function probe before creating schemas.
z.config({ jitless: true });
export { ALL_BOOKMARKS_VIEW, UNCATEGORIZED_ID } from "./constants";
export const postId = z.string().regex(/^[1-9]\d{0,19}$/);
const id = z.string().min(1).max(128);
const time = z.number().int().nonnegative();
export const identitySchema = z.object({
  installationId: z.uuid(),
  ownerId: z.uuid(),
  createdAt: time,
  defaultLibraryId: z.uuid(),
});
export type Identity = z.infer<typeof identitySchema>;
const name = z.string().trim().min(1).max(80).regex(/^[^\p{Cc}\p{Bidi_Control}]+$/u);
const username = z.string().regex(/^[A-Za-z0-9_]{1,15}$/);
const fields = {
  icon: z.string().trim().max(24).regex(/^[^\p{Cc}\p{Bidi_Control}]*$/u)
    .refine(value => !value || Array.from(new Intl.Segmenter().segment(value)).length === 1, "Choose one symbol").optional(),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  description: z.string().trim().max(500).optional(),
};
export const librarySchema = z.object({
  id,
  ownerId: id,
  name,
  xUsername: username.optional(),
  createdAt: time,
  updatedAt: time,
});
export const categorySchema = z.object({
  id,
  libraryId: id,
  name,
  normalizedName: name,
  sortOrder: z.number().int().nonnegative().optional(),
  ...fields,
  createdAt: time,
  updatedAt: time,
});
export const bookmarkSchema = z.object({
  libraryId: id,
  postId,
  originalUrl: z.string(),
  normalizedUrl: z.string(),
  categoryId: id,
  title: z.string().max(160).optional(),
  source: z.enum(["manual", "migration", "import", "supported-interaction"]),
  previewPolicy: z.enum(["local-only", "public-preview-allowed"]),
  savedAt: time.nullable(),
  savedOrder: z.number(),
  discoveredAt: time,
  createdAt: time,
  updatedAt: time,
});
export type Library = z.infer<typeof librarySchema>;
export type Category = z.infer<typeof categorySchema>;
export type Bookmark = z.infer<typeof bookmarkSchema>;
const scoped = { libraryId: id.optional() };
const query = {
  boundedScan: z.boolean().optional(),
  search: z.string().trim().max(256).optional(),
  categoryId: id.optional(),
  sort: z
    .enum([
      "discovered-newest",
      "discovered-oldest",
      "saved-newest",
      "saved-oldest",
    ])
    .default("discovered-newest"),
  limit: z.number().int().min(1).max(200).default(50),
  cursor: z.string().max(1024).optional(),
};
export const operation = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("LIBRARIES") }),
  z.strictObject({
    type: z.literal("CREATE_LIBRARY"),
    name,
  }),
  z.strictObject({
    type: z.literal("UPDATE_LIBRARY"),
    libraryId: id,
    name,
  }),
  z.strictObject({ type: z.literal("ACTIVE"), ...scoped }),
  z.strictObject({ type: z.literal("CATEGORIES"), ...scoped }),
  z.strictObject({
    type: z.literal("ASSIGNMENTS"),
    ...scoped,
    postIds: z.array(postId).max(128),
  }),
  z.strictObject({ type: z.literal("REORDER"), ...scoped, ids: z.array(id) }),
  z.strictObject({
    type: z.literal("CREATE_AND_ASSIGN"),
    native: z.literal(true).optional(),
    libraryId: id,
    name,
    ...fields,
    url: z.string().max(8192),
    title: z.string().max(160).optional(),
    localOnly: z.boolean().optional(),
  }),
  z.strictObject({ type: z.literal("COUNTS"), ...scoped }),
  z.strictObject({
    type: z.literal("CREATE_CATEGORY"),
    ...scoped,
    name,
    ...fields,
  }),
  z.strictObject({
    type: z.literal("RENAME_CATEGORY"),
    clearColor: z.boolean().optional(),
    ...scoped,
    categoryId: id,
    name,
    ...fields,
  }),
  z.strictObject({
    type: z.literal("DELETE_CATEGORY"),
    ...scoped,
    categoryId: id,
  }),
  z.strictObject({
    type: z.literal("SAVE"),
    native: z.literal(true).optional(),
    ...scoped,
    url: z.string().max(8192),
    categoryId: id.nullable().optional(),
    title: z.string().max(160).optional(),
    localOnly: z.boolean().optional(),
  }),
  z.strictObject({
    type: z.literal("MOVE"),
    ...scoped,
    postId,
    categoryId: id.nullable(),
  }),
  z.strictObject({ type: z.literal("NATIVE_UNSAVE"), ...scoped, postId }),
  z.strictObject({ type: z.literal("REMOVE"), ...scoped, postId }),
  z.strictObject({type:z.literal("RESTORE_ROWS"), ...scoped, postIds:z.array(postId).max(128)}),
  z.strictObject({ type: z.literal("GET"), ...scoped, postId }),
  z.strictObject({ type: z.literal("PAGE"), ...scoped, ...query }),
  z.strictObject({ type: z.literal("VIEW"), ...scoped, categoryId: id }),
]);
export const envelope = z.strictObject({
  type: z.literal("DATABASE"),
  account: username.nullable(),
  confirm: z.boolean().optional(),
  operation,
});
export type Operation = z.infer<typeof operation>;
export type PageQuery = Extract<Operation, { type: "PAGE" }>;
export interface Counts {
  total: number;
  uncategorized: number;
  custom: number;
  byCategory: Record<string, number>;
}
export interface View {
  libraryId: string;
  categories: Category[];
  counts: Counts;
  bookmarks: Bookmark[];
}
export type ServiceResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export interface OperationResults {
  ASSIGNMENTS: Record<string, string>;
  CREATE_AND_ASSIGN: Bookmark;
  REORDER: null;
  ACTIVE: Library;
  LIBRARIES: Library[];
  CREATE_LIBRARY: Library;
  UPDATE_LIBRARY: Library;
  CATEGORIES: Category[];
  COUNTS: Counts;
  VIEW: View;
  CREATE_CATEGORY: Category;
  RENAME_CATEGORY: Category;
  DELETE_CATEGORY: null;
  RESTORE_ROWS: Bookmark[];
  GET: Bookmark | null;
  SAVE: Bookmark;
  MOVE: null;
  NATIVE_UNSAVE: boolean;
  REMOVE: null;
  PAGE: { rows: Bookmark[]; cursor: string | null };
}

export const preferencesSchema = z.strictObject({
  picker: z.boolean(),
  appearance: z.enum(["auto", "light", "dark"]),
});
export type Preferences = z.infer<typeof preferencesSchema>;
const backupId = z.string().regex(/^[a-z0-9_-]{1,128}$/i);
const backupLibrary = librarySchema.omit({ownerId:true, xUsername:true}).extend({
  id: z.uuid(),
  account: username.nullable(),
  categories: z.array(categorySchema.omit({libraryId:true, normalizedName:true})
    .extend({id:backupId}).strict()).max(10000),
  bookmarks: z.array(bookmarkSchema.omit({
    libraryId:true, originalUrl:true, title:true, source:true,
  }).extend({categoryId:backupId, normalizedUrl:z.string().max(100), savedOrder:z.int()}).strict()).max(100000),
}).strict();
export const backupSchema = z.strictObject({
  format:z.literal("x-bookmark-manager"),
  version:z.literal(1),
  libraries:z.array(backupLibrary).min(1).max(256),
  preferences:preferencesSchema,
});
export type Backup = z.infer<typeof backupSchema>;
export const localCommand = z.discriminatedUnion("type", [
  z.strictObject({type:z.literal("LOCAL_INFO")}),
  z.strictObject({type:z.literal("SET_PREFERENCES"), preferences:preferencesSchema}),
  z.strictObject({type:z.literal("LINK_LIBRARY"), libraryId:z.uuid(), account:username, confirm:z.literal(true)}),
  z.strictObject({type:z.literal("EXPORT"), ids:z.array(z.uuid()).min(1).max(256)}),
  z.strictObject({type:z.literal("RESTORE"), json:z.string().max(16000000), target:z.uuid().nullable(),
    preferences:z.boolean(), confirmation:z.string().length(64).optional()}),
]);
export type LocalCommand = z.infer<typeof localCommand>;
