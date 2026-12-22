// Homes, their storage places, and which home the pantry shows (ADR-0019).
import { asc, eq, inArray, isNull } from 'drizzle-orm';

import { newId } from '@/lib/id';
import { pickPlace, sortPlaces, type WhereToPut } from '@/features/pantry/homes';

import { appMeta, homes, inventoryItems, shoppingItems, storagePlaces } from '../schema/tables';
import { STORAGE_LOCATIONS, type StorageLocation } from '../schema/types';
import type { AppDb } from '../types';

export type PlaceRow = typeof storagePlaces.$inferSelect;
export type HomeRow = typeof homes.$inferSelect & { places: PlaceRow[] };

type Reader = Pick<AppDb, 'select'>;
type Writer = Pick<AppDb, 'select' | 'insert' | 'update'>;

const CURRENT_KEY = 'current_home';
/** Stored when the pantry shows every home at once. */
const ALL = 'all';
export const FIRST_HOME = 'home-1';

/** Every home with its places, in the order they were added. */
export function listHomes(db: Reader): HomeRow[] {
  const places = db.select().from(storagePlaces).all();
  return db
    .select()
    .from(homes)
    .orderBy(asc(homes.sortOrder), asc(homes.createdAt))
    .all()
    .map((home) => ({
      ...home,
      places: sortPlaces(places.filter((place) => place.homeId === home.id)),
    }));
}

/** The home the pantry shows; null means all of them. */
export function currentHomeId(db: Reader): string | null {
  const stored = db.select().from(appMeta).where(eq(appMeta.key, CURRENT_KEY)).get()?.value;
  const known = listHomes(db);
  if (stored === ALL && known.length > 1) return null;
  return (known.find((home) => home.id === stored) ?? known[0])?.id ?? null;
}

export function setCurrentHome(db: Writer, id: string | null): void {
  const value = id ?? ALL;
  db.insert(appMeta)
    .values({ key: CURRENT_KEY, value })
    .onConflictDoUpdate({ target: appMeta.key, set: { value } })
    .run();
}

/** Where new things go: the home on screen, or the first one while all are shown. */
export const targetHomeId = (db: Reader): string | null =>
  currentHomeId(db) ?? listHomes(db)[0]?.id ?? null;

export const placesOfHome = (db: Reader, homeId: string | null): PlaceRow[] =>
  listHomes(db).find((home) => home.id === homeId)?.places ?? [];

/** The place and its kind for something that arrives, in the given home or the one on screen. */
export function resolvePlace(
  db: Reader,
  where: WhereToPut,
  homeId?: string | null,
): { placeId: string | null; location: StorageLocation } {
  if (where.placeId) {
    const chosen = db.select().from(storagePlaces).where(eq(storagePlaces.id, where.placeId)).get();
    if (chosen) return { placeId: chosen.id, location: chosen.kind };
  }
  const place = pickPlace(placesOfHome(db, homeId ?? targetHomeId(db)), {
    location: where.location,
  });
  return { placeId: place?.id ?? null, location: place?.kind ?? where.location };
}

/**
 * There is always one home with the four usual places, and everything has a place: stock from
 * before homes existed, from an older backup, or back from the bin after its place was deleted.
 */
export function ensureHomes(db: AppDb, now: number = Date.now()): void {
  if (!db.select({ id: homes.id }).from(homes).limit(1).get()) {
    db.insert(homes).values({ id: FIRST_HOME, name: '', sortOrder: 0, createdAt: now }).run();
    addUsualPlaces(db, FIRST_HOME, now, (kind) => `${FIRST_HOME}-${kind}`);
  }
  const first = listHomes(db)[0];
  if (!first) return;
  for (const location of STORAGE_LOCATIONS) {
    const loose = db
      .select({ id: inventoryItems.id, location: inventoryItems.location })
      .from(inventoryItems)
      .where(isNull(inventoryItems.placeId))
      .all()
      .filter((item) => item.location === location)
      .map((item) => item.id);
    if (loose.length === 0) continue;
    db.update(inventoryItems)
      .set(resolvePlace(db, { location }, first.id))
      .where(inArray(inventoryItems.id, loose))
      .run();
  }
  if (db.select().from(shoppingItems).where(isNull(shoppingItems.homeId)).limit(1).get()) {
    db.update(shoppingItems).set({ homeId: first.id }).where(isNull(shoppingItems.homeId)).run();
  }
}

function addUsualPlaces(
  db: Writer,
  homeId: string,
  now: number,
  idOf: (kind: StorageLocation) => string = () => newId(),
): void {
  db.insert(storagePlaces)
    .values(
      STORAGE_LOCATIONS.map((kind, sortOrder) => ({
        id: idOf(kind),
        homeId,
        kind,
        name: null,
        spot: null,
        sortOrder,
        createdAt: now,
      })),
    )
    .run();
}

/** A new home starts with the four usual places. */
export function addHome(db: AppDb, name: string, now: number = Date.now()): string {
  const id = newId();
  db.transaction((tx) => {
    const last = Math.max(-1, ...listHomes(tx).map((home) => home.sortOrder));
    tx.insert(homes)
      .values({ id, name: name.trim(), sortOrder: last + 1, createdAt: now })
      .run();
    addUsualPlaces(tx, id, now);
  });
  return id;
}

export function renameHome(db: AppDb, id: string, name: string): void {
  db.update(homes).set({ name: name.trim() }).where(eq(homes.id, id)).run();
}

export type PlaceInput = { kind: StorageLocation; name: string | null; spot: string | null };

const clean = (text: string | null) => text?.trim() || null;

export function addPlace(
  db: Writer,
  homeId: string,
  input: PlaceInput,
  now: number = Date.now(),
): string {
  const id = newId();
  const last = Math.max(-1, ...placesOfHome(db, homeId).map((place) => place.sortOrder));
  db.insert(storagePlaces)
    .values({
      id,
      homeId,
      kind: input.kind,
      name: clean(input.name),
      spot: clean(input.spot),
      sortOrder: last + 1,
      createdAt: now,
    })
    .run();
  return id;
}

/** Changing the kind changes it for what is stored there too. */
export function updatePlace(db: AppDb, id: string, input: PlaceInput): void {
  db.transaction((tx) => {
    tx.update(storagePlaces)
      .set({ kind: input.kind, name: clean(input.name), spot: clean(input.spot) })
      .where(eq(storagePlaces.id, id))
      .run();
    tx.update(inventoryItems)
      .set({ location: input.kind })
      .where(eq(inventoryItems.placeId, id))
      .run();
  });
}
