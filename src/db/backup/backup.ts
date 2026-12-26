// Full archive backup (F28): every table as JSON plus the photo files, in one ZIP.
// Pure code (database + bytes), so the round trip is unit tested in Node.
// File access on the phone lives in `src/features/backup`.
import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { z } from 'zod';

import { isAbsoluteUri, PHOTO_DIR } from '@/lib/photoSize';
import { bytesSource, readZip, writeZip, ZipError, type ZipEntry, type ZipSource } from '@/lib/zip';
import journal from '../migrations/meta/_journal.json';
import { ensureHomes } from '../repositories/homes';
import { rebuildAllRecipeFacts } from '../repositories/derived';
import { migrateRecipeTermsToIds } from '../repositories/terms';
import { mapTrashPhotos, trashPhotoUris } from '../repositories/trash';
import * as t from '../schema/tables';
import type { TrashPayload } from '../schema/types';
import type { AppDb } from '../types';

export const BACKUP_FORMAT = 'ricettario-backup';
export const BACKUP_FORMAT_VERSION = 1;
/** Number of database migrations this app knows. A backup from a newer schema is refused. */
export const SCHEMA_VERSION = journal.entries.length;

const MANIFEST = 'manifest.json';
const DATA = 'data.json';
const IMAGES = 'images/';

/**
 * How each table is handled. "content" tables are the user's archive and are
 * replaced completely. "reference" tables mix app seed data with the user's own
 * rows: only the user's rows are backed up and replaced, the seed stays as the
 * installed app ships it.
 */
type TableSpec = {
  name: string;
  table: SQLiteTable;
  /** Rows the user owns. Undefined: all rows. */
  own?: SQL;
  /** Rows that ship with the app carry choices of the user (hidden, favourite): backed up too. */
  choices?: boolean;
};

/** Drafts (docs/adr/0037) are not in a backup: unfinished work stays on its device. */
const TABLES: readonly TableSpec[] = [
  { name: 'ingredients', table: t.ingredients, own: eq(t.ingredients.isSeeded, false) },
  { name: 'terms', table: t.terms, own: eq(t.terms.isSeeded, false) },
  { name: 'places', table: t.places, own: eq(t.places.isSeeded, false) },
  { name: 'themes', table: t.themes, own: eq(t.themes.isSeeded, false) },
  { name: 'dishes', table: t.dishes, own: eq(t.dishes.isSeeded, false) },
  { name: 'dish_families', table: t.dishFamilies },
  { name: 'diet_definitions', table: t.dietDefinitions },
  { name: 'recipes', table: t.recipes },
  { name: 'recipe_translations', table: t.recipeTranslations },
  { name: 'recipe_ingredients', table: t.recipeIngredients },
  { name: 'recipe_steps', table: t.recipeSteps },
  { name: 'photos', table: t.photos },
  { name: 'homes', table: t.homes },
  { name: 'storage_places', table: t.storagePlaces },
  { name: 'inventory_items', table: t.inventoryItems },
  { name: 'shopping_items', table: t.shoppingItems },
  {
    name: 'stores',
    table: t.stores,
    own: eq(t.stores.isSeeded, false),
    choices: true,
  },
  { name: 'price_records', table: t.priceRecords },
  { name: 'trash_items', table: t.trashItems },
  { name: 'barcode_products', table: t.barcodeProducts },
  { name: 'learn_cards', table: t.learnCards },
  { name: 'food_aisles', table: t.foodAisles },
  { name: 'ingredient_spellings', table: t.ingredientSpellings },
  { name: 'user_profile', table: t.userProfile },
  { name: 'top_recipes', table: t.topRecipes },
  { name: 'my_collections', table: t.myCollections },
  { name: 'recipe_origins', table: t.recipeOrigins },
  { name: 'recipe_themes', table: t.recipeThemes },
  { name: 'dish_family_members', table: t.dishFamilyMembers },
  { name: 'origin_claims', table: t.originClaims },
  {
    name: 'ingredient_nutrition',
    table: t.ingredientNutrition,
    own: eq(t.ingredientNutrition.isUserOverride, true),
  },
];
// recipe_nutrition and recipe_diets are derived from the tables above: not backed up,
// rebuilt after a restore. Older backups that contain them are read without them.

type Row = Record<string, unknown>;

export type BackupData = {
  tables: Record<string, Row[]>;
  /** Settings that belong to the person, not the phone (diet, allergens, Discover). Absent in old backups. */
  settings?: Record<string, string>;
};

export type BackupManifest = {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  schemaVersion: number;
  appVersion: string;
  createdAt: number;
  counts: { recipes: number; photos: number };
};

const manifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.number().int(),
  schemaVersion: z.number().int(),
  appVersion: z.string(),
  createdAt: z.number(),
  counts: z.object({ recipes: z.number().int(), photos: z.number().int() }),
});

const dataSchema = z.object({
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
  settings: z.record(z.string(), z.string()).optional(),
});

export class BackupError extends Error {
  constructor(
    readonly reason: 'notABackup' | 'newerVersion' | 'damaged' | 'missingImage',
    message: string,
  ) {
    super(message);
    this.name = 'BackupError';
  }
}

/** File name of a photo inside the ZIP (and in the photo folder after restore). */
function imageName(stored: string): string {
  const base = stored.split(/[\\/]/).pop() ?? stored;
  return base.replace(/[^A-Za-z0-9._-]/g, '_');
}

/** Reads the archive. Photo paths are normalised to "photos/<file>". */
export function snapshot(db: AppDb): BackupData {
  const tables: Record<string, Row[]> = {};
  for (const spec of TABLES) {
    const query = db.select().from(spec.table);
    const rows = (spec.own && !spec.choices ? query.where(spec.own) : query).all() as Row[];
    tables[spec.name] = rows;
  }
  tables.photos = (tables.photos ?? []).map((row) => ({
    ...row,
    uriLocal: `${PHOTO_DIR}/${imageName(String(row.uriLocal))}`,
    // Thumbnails are not in the ZIP; the app makes them again after a restore.
    thumbUri: null,
  }));
  // Photos of deleted recipes travel along, so the bin still works after a restore.
  tables.trash_items = (tables.trash_items ?? []).map((row) => ({
    ...row,
    payload: mapTrashPhotos(row.payload as TrashPayload, (uri) => `${PHOTO_DIR}/${imageName(uri)}`),
  }));
  return { tables };
}

/**
 * Leaves out photos whose file is gone from the phone (names as in the ZIP), so one
 * lost file does not block the backup of everything else. A recipe whose cover was
 * such a photo keeps no cover.
 */
export function withoutPhotos(data: BackupData, missing: ReadonlySet<string>): BackupData {
  if (missing.size === 0) return data;
  const photos = data.tables.photos ?? [];
  const dropped = new Set(
    photos.filter((row) => missing.has(imageName(String(row.uriLocal)))).map((row) => row.id),
  );
  return {
    ...data,
    tables: {
      ...data.tables,
      photos: photos.filter((row) => !dropped.has(row.id)),
      recipes: (data.tables.recipes ?? []).map((row) =>
        dropped.has(row.coverPhotoId) ? { ...row, coverPhotoId: null } : row,
      ),
    },
  };
}

/** Photo files the backup needs: stored path in the app -> name in the ZIP. */
export function photoFilesToBackup(db: AppDb): { stored: string; name: string }[] {
  return allPhotoUris(db).map((uri) => ({ stored: uri, name: imageName(uri) }));
}

/** Photo files in use: of recipes and steps, and of what lies in the recycle bin. */
function allPhotoUris(db: AppDb): string[] {
  const live = db.select({ uri: t.photos.uriLocal }).from(t.photos).all();
  const binned = db.select({ payload: t.trashItems.payload }).from(t.trashItems).all();
  return [...live.map((row) => row.uri), ...binned.flatMap((row) => trashPhotoUris(row.payload))];
}

/** A photo of the backup. It is read when its turn comes, so they are never in memory together. */
export type BackupPhoto = { name: string; read: () => Promise<Uint8Array> | Uint8Array };

type Meta = { appVersion: string; now?: () => number; onPhoto?: (done: number) => void };

/** Writes the ZIP piece by piece and returns its length. */
export async function writeBackup(
  write: (bytes: Uint8Array) => Promise<void> | void,
  data: BackupData,
  photos: readonly BackupPhoto[],
  meta: Meta,
): Promise<number> {
  const now = (meta.now ?? Date.now)();
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    appVersion: meta.appVersion,
    createdAt: now,
    counts: {
      recipes: data.tables.recipes?.length ?? 0,
      photos: data.tables.photos?.length ?? 0,
    },
  };
  const texts = [
    { name: MANIFEST, text: JSON.stringify(manifest, null, 2) },
    { name: DATA, text: JSON.stringify(data) },
  ];
  return writeZip(
    write,
    [...texts, ...photos.map(({ name, read }) => ({ name: `${IMAGES}${name}`, read }))],
    {
      date: new Date(now),
      onEntry: (done) => {
        if (done > texts.length) meta.onPhoto?.(done - texts.length);
      },
    },
  );
}

/** The same in memory, for tests and small archives. */
export async function createBackupZip(
  data: BackupData,
  images: ReadonlyMap<string, Uint8Array>,
  meta: Meta,
): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const photos = [...images].map(([name, bytes]) => ({ name, read: () => bytes }));
  const length = await writeBackup((bytes) => void parts.push(bytes), data, photos, meta);
  const zip = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    zip.set(part, at);
    at += part.length;
  }
  return zip;
}

export type OpenedBackup = {
  manifest: BackupManifest;
  data: BackupData;
  /** Photo files by name. Each is read from the backup when it is needed. */
  images: Map<string, ZipEntry>;
};

/** Reads and checks a backup without touching the database. */
export async function openBackup(source: ZipSource): Promise<OpenedBackup> {
  let files: Map<string, ZipEntry>;
  try {
    files = await readZip(source);
  } catch (error) {
    if (error instanceof ZipError) throw new BackupError('notABackup', 'Not a ZIP file');
    throw error;
  }
  const manifestFile = files.get(MANIFEST);
  const dataFile = files.get(DATA);
  if (!manifestFile || !dataFile) throw new BackupError('notABackup', 'Missing manifest or data');

  const manifestResult = manifestSchema.safeParse(safeJson(await textOf(manifestFile)));
  if (!manifestResult.success) throw new BackupError('notABackup', 'Invalid manifest');
  const manifest = manifestResult.data as BackupManifest;
  if (manifest.formatVersion > BACKUP_FORMAT_VERSION || manifest.schemaVersion > SCHEMA_VERSION) {
    throw new BackupError('newerVersion', 'Backup was made with a newer app version');
  }

  const dataResult = dataSchema.safeParse(safeJson(await textOf(dataFile)));
  if (!dataResult.success) throw new BackupError('damaged', 'Invalid data');

  const images = new Map<string, ZipEntry>();
  for (const [name, file] of files) {
    if (name.startsWith(IMAGES)) images.set(name.slice(IMAGES.length), file);
  }
  for (const photo of dataResult.data.tables.photos ?? []) {
    const name = imageName(String(photo.uriLocal));
    if (!images.has(name)) throw new BackupError('missingImage', `Missing image ${name}`);
  }
  return { manifest, data: dataResult.data, images };
}

export const openBackupZip = (bytes: Uint8Array): Promise<OpenedBackup> =>
  openBackup(bytesSource(bytes));

/** The contents of one file of the backup; "damaged" when it cannot be unpacked. */
export async function readBackupFile(file: ZipEntry): Promise<Uint8Array> {
  try {
    return await file.read();
  } catch (error) {
    if (error instanceof ZipError) throw new BackupError('damaged', error.message);
    throw error;
  }
}

const textOf = async (file: ZipEntry): Promise<string> =>
  new TextDecoder().decode(await readBackupFile(file));

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Seeded stores stay in the app; what the user chose for them comes from the backup. */
function restoreStoreChoices(tx: Pick<AppDb, 'update'>, rows: readonly Row[]): void {
  for (const row of rows as (typeof t.stores.$inferSelect)[]) {
    const { name, kind, isHidden, isFavorite, sortOrder } = row;
    tx.update(t.stores)
      .set({ name, kind, isHidden, isFavorite, sortOrder })
      .where(eq(t.stores.id, row.id))
      .run();
  }
}

/**
 * Replaces the archive with the backup in one transaction: either everything is
 * restored or nothing changes. Photo files must already be written to
 * "photos/<name>". Returns the photo paths that were in use before, so the
 * caller can delete files no longer referenced.
 */
export function restoreSnapshot(db: AppDb, data: BackupData): { previousPhotos: string[] } {
  const previousPhotos = allPhotoUris(db);

  db.transaction((tx) => {
    // Rows may reference each other in any order (variants, photos, origins):
    // check foreign keys once at the end of the transaction.
    tx.run(sql`PRAGMA defer_foreign_keys = ON`);
    for (const spec of [...TABLES].reverse()) {
      const query = tx.delete(spec.table);
      (spec.own ? query.where(and(spec.own)) : query).run();
    }
    for (const spec of TABLES) {
      const rows = data.tables[spec.name] ?? [];
      for (let i = 0; i < rows.length; i += 50) {
        const chunk = rows.slice(i, i + 50);
        // Rows come from `snapshot`, so they have the table's own shape.
        tx.insert(spec.table)
          .values(chunk as never[])
          .onConflictDoNothing()
          .run();
      }
      if (spec.choices) restoreStoreChoices(tx, rows);
    }
    const violations = tx.all(sql`PRAGMA foreign_key_check`);
    if (violations.length > 0) {
      throw new BackupError('damaged', `Backup has ${violations.length} broken references`);
    }
    // Backups older than the term library may still hold free-text values.
    migrateRecipeTermsToIds(tx);
    // Backups from before homes have stock without a place.
    ensureHomes(tx);
    rebuildAllRecipeFacts(tx);
  });
  return { previousPhotos };
}

/** Paths that were in use before the restore and are not part of the restored archive. */
export function orphanedPhotos(previous: readonly string[], data: BackupData): string[] {
  const kept = new Set([
    ...(data.tables.photos ?? []).map((row) => String(row.uriLocal)),
    ...(data.tables.trash_items ?? []).flatMap((row) =>
      trashPhotoUris(row.payload as TrashPayload),
    ),
  ]);
  return previous.filter((path) => !kept.has(path) && !isAbsoluteUri(path));
}

export { imageName as backupImageName };
