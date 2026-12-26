// The recycle bin (ADR-0018). Deleting takes the rows out of their tables and keeps them whole in
// one place: the thing itself, everything that hangs on it, and the links other rows had to it.
// What hangs on what is read from the schema's foreign keys, so a new table is covered by itself.
import { and, desc, eq, getTableColumns, inArray, isNull, lt, sql, type Column } from 'drizzle-orm';
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';

import { newId } from '@/lib/id';

import * as schema from '../schema/tables';
import type { TrashKind, TrashPayload } from '../schema/types';
import { convertTags } from '../seed/convertTags';
import type { AppDb } from '../types';
import { refreshRecipeFacts } from './derived';
import { ensureHomes } from './homes';
import { deleteRecipePhoto, setCoverPhoto } from './photos';
import { keepTopTen } from './profile';

/** After this many days a deleted thing is gone for good. */
export const TRASH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

type Row = Record<string, unknown>;
type Clock = { now?: () => number };

const { photos, recipes, recipeSteps, trashItems } = schema;

const TABLE_OF: Record<TrashKind, SQLiteTable> = {
  recipe: recipes,
  stock: schema.inventoryItems,
  shopping: schema.shoppingItems,
  photo: photos,
  food: schema.ingredients,
  store: schema.stores,
  price: schema.priceRecords,
  home: schema.homes,
  place: schema.storagePlaces,
};

// Computed from the recipe itself and rebuilt when it comes back.
const COMPUTED: ReadonlySet<SQLiteTable> = new Set<SQLiteTable>([schema.recipeNutrition]);

type Reference = {
  child: SQLiteTable;
  /** Key of the column in a row object, and the column. */
  key: string;
  column: Column;
  parent: SQLiteTable;
  parentKey: string;
  onDelete: string | undefined;
};

type Schema = { tables: Map<string, SQLiteTable>; references: Reference[] };
let known: Schema | null = null;

const keyOf = (table: SQLiteTable, column: Column): string =>
  Object.entries(getTableColumns(table)).find(([, c]) => c.name === column.name)?.[0] ??
  column.name;

/** Tables and foreign keys of the app, read once from the schema. */
function knownSchema(): Schema {
  if (known) return known;
  const tables = new Map<string, SQLiteTable>();
  for (const value of Object.values(schema)) tables.set(getTableConfig(value).name, value);
  const references: Reference[] = [];
  for (const child of tables.values()) {
    for (const foreignKey of getTableConfig(child).foreignKeys) {
      const { columns, foreignColumns, foreignTable } = foreignKey.reference();
      const column = columns[0];
      const parentColumn = foreignColumns[0];
      const parent = tables.get(getTableConfig(foreignTable).name);
      if (!column || !parentColumn || !parent) continue;
      references.push({
        child,
        key: keyOf(child, column),
        column,
        parent,
        parentKey: keyOf(parent, parentColumn),
        onDelete: foreignKey.onDelete,
      });
    }
  }
  known = { tables, references };
  return known;
}

const columnOf = (table: SQLiteTable, key: string): Column => {
  const column = (getTableColumns(table) as Record<string, Column>)[key];
  if (!column) throw new Error(`No column ${key}`);
  return column;
};

const rowsWhere = (db: AppDb, table: SQLiteTable, column: Column, ids: readonly string[]): Row[] =>
  ids.length === 0
    ? []
    : (db
        .select()
        .from(table)
        .where(inArray(column, [...ids]))
        .all() as Row[]);

/** The row with everything below it, and the links that break when it goes. */
function capture(db: AppDb, table: SQLiteTable, id: string): TrashPayload {
  const { references } = knownSchema();
  const payload: TrashPayload = { tables: [], links: [] };
  const visit = (current: SQLiteTable, rows: Row[]) => {
    if (rows.length === 0 || COMPUTED.has(current)) return;
    payload.tables.push({ name: getTableConfig(current).name, rows });
    if (current === recipes || current === recipeSteps) {
      const ownerType = current === recipes ? 'recipe' : 'step';
      const owned = rowsWhere(
        db,
        photos,
        photos.ownerId,
        rows.map((row) => String(row.id)),
      ).filter((photo) => photo.ownerType === ownerType);
      if (owned.length > 0) payload.tables.push({ name: 'photos', rows: owned });
    }
    for (const reference of references.filter((r) => r.parent === current)) {
      const parents = rows.map((row) => String(row[reference.parentKey]));
      const children = rowsWhere(db, reference.child, reference.column, parents);
      if (reference.onDelete === 'cascade') visit(reference.child, children);
      else if (reference.onDelete === 'set null') {
        for (const to of parents) {
          const ids = children
            .filter((row) => row[reference.key] === to)
            .map((row) => String(row.id ?? row.gtin));
          if (ids.length > 0) {
            const name = getTableConfig(reference.child).name;
            payload.links.push({ table: name, column: reference.key, ids, to });
          }
        }
      }
    }
  };
  visit(table, rowsWhere(db, table, columnOf(table, 'id'), [id]));
  return payload;
}

const localName = (names: unknown): string =>
  Object.values((names ?? {}) as Record<string, string>).find(Boolean) ?? '';

/**
 * Moves things into the bin. Things that ship with the app (seeded foods and shops) stay.
 * Returns the ids in the bin, for "Undo".
 */
export function moveToTrash(
  db: AppDb,
  kind: TrashKind,
  ids: readonly string[],
  options: Clock & { titleOf?: (row: Row) => string } = {},
): string[] {
  const table = TABLE_OF[kind];
  const now = (options.now ?? Date.now)();
  return db.transaction((tx) => {
    // Everything is read before anything goes, so links between things deleted together survive.
    const found = [...new Set(ids)].flatMap((id) => {
      const payload = capture(tx, table, id);
      const row = payload.tables[0]?.rows[0];
      if (!row || row.isSeeded === true) return [];
      return [{ id, row, payload }];
    });
    const binned = found.map(({ id, row, payload }) => {
      let ownerTitle: string | undefined;
      if (kind === 'photo') {
        const recipe = tx
          .select({ title: recipes.title, cover: recipes.coverPhotoId })
          .from(recipes)
          .where(eq(recipes.id, String(row.ownerId)))
          .get();
        payload.wasCover = recipe?.cover === id;
        ownerTitle = recipe?.title;
      }
      const title =
        options.titleOf?.(row) ?? ownerTitle ?? row.title ?? row.name ?? localName(row.names);
      const trashId = newId();
      tx.insert(trashItems)
        .values({ id: trashId, kind, title: String(title), payload, deletedAt: now })
        .run();
      return trashId;
    });
    for (const { id, payload } of found) {
      if (kind === 'photo') {
        deleteRecipePhoto(tx, id);
        continue;
      }
      takeOut(tx, payload);
    }
    return binned;
  });
}

/**
 * Removes the rows one table at a time. Columns added to an existing table have no "on delete"
 * rule in SQLite whatever the schema says, so nothing is left to the database's own cascade.
 */
function takeOut(db: AppDb, payload: TrashPayload): void {
  const { tables } = knownSchema();
  for (const link of payload.links) {
    const table = tables.get(link.table);
    if (!table) continue;
    db.update(table)
      .set({ [link.column]: null })
      .where(eq(columnOf(table, link.column), link.to))
      .run();
  }
  for (const { name, rows } of [...payload.tables].reverse()) {
    const table = tables.get(name);
    const id = table && getTableConfig(table).columns.find((column) => column.primary);
    // Tables with a key of two columns were created with their rule and cascade by themselves.
    if (!table || !id) continue;
    const ids = rows.map((row) => String(row[keyOf(table, id)]));
    db.delete(table).where(inArray(id, ids)).run();
  }
}

/** What one restore has already seen in the database. It only adds rows, so what is there stays. */
type Seen = Map<SQLiteTable, Set<string>>;

function exists(db: AppDb, table: SQLiteTable, column: Column, id: string, seen: Seen): boolean {
  let ids = seen.get(table);
  if (!ids) seen.set(table, (ids = new Set()));
  if (ids.has(id)) return true;
  const found =
    db
      .select({ one: sql`1` })
      .from(table)
      .where(eq(column, id))
      .get() !== undefined;
  if (found) ids.add(id);
  return found;
}

/** A row may point to something that is gone by now: the link goes, or the row when it needs it. */
function fitRow(db: AppDb, table: SQLiteTable, row: Row, seen: Seen): Row | null {
  const fitted = { ...row };
  for (const reference of knownSchema().references.filter((r) => r.child === table)) {
    const target = fitted[reference.key];
    if (target === null || target === undefined) continue;
    const parent = columnOf(reference.parent, reference.parentKey);
    if (exists(db, reference.parent, parent, String(target), seen)) continue;
    if (reference.column.notNull) return null;
    fitted[reference.key] = null;
  }
  return fitted;
}

export type RestoreResult = { restored: number; /** What it belonged to is gone. */ kept: number };

/** Puts things back where they were. One whose recipe or place is gone stays in the bin. */
export function restoreFromTrash(db: AppDb, trashIds: readonly string[]): RestoreResult {
  const result: RestoreResult = { restored: 0, kept: 0 };
  if (trashIds.length === 0) return result;
  const { tables } = knownSchema();
  db.transaction((tx) => {
    const items = tx
      .select()
      .from(trashItems)
      .where(inArray(trashItems.id, [...trashIds]))
      .all();
    const seen: Seen = new Map();
    const recipeIds: string[] = [];
    for (const item of items) {
      if (!restoreOne(tx, item, tables, seen)) {
        result.kept += 1;
        continue;
      }
      if (item.kind === 'recipe') recipeIds.push(String(item.payload.tables[0]?.rows[0]?.id));
      tx.delete(trashItems).where(eq(trashItems.id, item.id)).run();
      result.restored += 1;
    }
    // They may have been thrown away by an older version.
    if (recipeIds.length > 0) convertTags(tx, recipeIds);
    refreshRecipeFacts(tx, recipeIds);
    // Their places among the ten best may have been given away meanwhile.
    for (const id of recipeIds) keepTopTen(tx, id);
    // Stock whose place is gone for good goes to the usual place of the first home.
    ensureHomes(tx);
  });
  return result;
}

function restoreOne(
  db: AppDb,
  item: typeof trashItems.$inferSelect,
  tables: Schema['tables'],
  seen: Seen,
): boolean {
  const { payload } = item;
  const main = payload.tables[0];
  const mainTable = main && tables.get(main.name);
  const mainRow = main?.rows[0];
  if (!mainTable || !mainRow || !fitRow(db, mainTable, mainRow, seen)) return false;
  if (item.kind === 'photo') {
    const owner = mainRow.ownerType === 'step' ? recipeSteps : recipes;
    if (rowsWhere(db, owner, owner.id, [String(mainRow.ownerId)]).length === 0) return false;
  }
  for (const { name, rows } of payload.tables) {
    const table = tables.get(name);
    if (!table) continue;
    for (const row of rows) {
      const fitted = fitRow(db, table, row, seen);
      // The row comes from the same table, so it has its shape.
      if (fitted)
        db.insert(table)
          .values(fitted as never)
          .onConflictDoNothing()
          .run();
    }
  }
  for (const link of payload.links) {
    const table = tables.get(link.table);
    if (!table) continue;
    const id = getTableConfig(table).columns.find((column) => column.primary);
    if (!id) continue;
    db.update(table)
      .set({ [link.column]: link.to })
      .where(and(inArray(id, link.ids), isNull(columnOf(table, link.column))))
      .run();
  }
  if (item.kind === 'photo' && mainRow.ownerType === 'recipe') {
    const recipe = db
      .select({ cover: recipes.coverPhotoId })
      .from(recipes)
      .where(eq(recipes.id, String(mainRow.ownerId)))
      .get();
    if (payload.wasCover || !recipe?.cover)
      setCoverPhoto(db, String(mainRow.ownerId), String(mainRow.id));
  }
  return true;
}

export type TrashEntry = { id: string; kind: TrashKind; title: string; deletedAt: number };

/** What is in the bin, newest first. */
export function listTrash(db: AppDb): TrashEntry[] {
  return db
    .select({
      id: trashItems.id,
      kind: trashItems.kind,
      title: trashItems.title,
      deletedAt: trashItems.deletedAt,
    })
    .from(trashItems)
    .orderBy(desc(trashItems.deletedAt), trashItems.title)
    .all();
}

/** Days until a deleted thing is gone for good; at least one while it is still there. */
export const daysLeft = (deletedAt: number, now: number): number =>
  Math.max(1, Math.ceil((deletedAt + TRASH_DAYS * DAY_MS - now) / DAY_MS));

/** Deletes for good. Returns the photo files the caller should delete from the phone. */
export function purgeTrash(db: AppDb, trashIds: readonly string[]): { photoUris: string[] } {
  if (trashIds.length === 0) return { photoUris: [] };
  const where = inArray(trashItems.id, [...trashIds]);
  const rows = db.select({ payload: trashItems.payload }).from(trashItems).where(where).all();
  db.delete(trashItems).where(where).run();
  return { photoUris: rows.flatMap((row) => trashPhotoUris(row.payload)) };
}

/** Empties what has been in the bin for longer than 30 days. */
export function purgeExpired(db: AppDb, now: number = Date.now()): { photoUris: string[] } {
  const old = db
    .select({ id: trashItems.id })
    .from(trashItems)
    .where(lt(trashItems.deletedAt, now - TRASH_DAYS * DAY_MS))
    .all();
  return purgeTrash(
    db,
    old.map((row) => row.id),
  );
}

const photoRows = (payload: TrashPayload): Row[] =>
  payload.tables.filter((table) => table.name === 'photos').flatMap((table) => table.rows);

export const trashPhotoUris = (payload: TrashPayload): string[] =>
  photoRows(payload).map((row) => String(row.uriLocal));

/** The payload with other photo paths; list thumbnails are made again by the app. */
export function mapTrashPhotos(payload: TrashPayload, path: (uri: string) => string): TrashPayload {
  return {
    ...payload,
    tables: payload.tables.map((table) =>
      table.name === 'photos'
        ? {
            ...table,
            rows: table.rows.map((row) => ({
              ...row,
              uriLocal: path(String(row.uriLocal)),
              thumbUri: null,
            })),
          }
        : table,
    ),
  };
}
