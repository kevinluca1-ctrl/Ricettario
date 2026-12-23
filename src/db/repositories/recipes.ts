import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';

import { MIN_COMPLETENESS } from '@/features/diets/classifyDiets';
import type { MacroFilterKey } from '@/features/diets/recipeFacts';
import { isLanguage } from '@/i18n/languages';
import { newId } from '@/lib/id';
import {
  recipeInputSchema,
  type RecipeInput,
  type RecipeInputDraft,
} from '@/features/recipes/schema';
import {
  ingredients,
  photos,
  recipeDiets,
  recipeIngredients,
  recipeNutrition,
  recipeOrigins,
  recipes,
  recipeSteps,
  recipeThemes,
  recipeTranslations,
} from '../schema/tables';
import type { SpiceLevel, VariantType } from '../schema/types';
import { recipeTitles, type RecipeTitles, type TitleChoice } from '@/features/titles/titles';
import type { AppDb } from '../types';
import { refreshRecipeFacts } from './derived';
import { foodPlacer } from './ownFoods';
import {
  getStepsWithPhotos,
  replaceSteps,
  toStepPhotoInput,
  type RecipeStepWithPhotos,
} from './steps';
import { refreshTranslatedTitles } from './translations';

export type RecipeRow = typeof recipes.$inferSelect;
export type RecipeIngredientRow = typeof recipeIngredients.$inferSelect;
export type RecipeStepRow = typeof recipeSteps.$inferSelect;
export type RecipeOriginRow = typeof recipeOrigins.$inferSelect;
export type PhotoRow = typeof photos.$inferSelect;

export type RecipeLink = { id: string; title: string };

/** An ingredient line plus what display needs from the linked ingredient. */
export type RecipeIngredientView = RecipeIngredientRow & {
  densityGPerMl: number | null;
  isLiquid: boolean | null;
};

export type RecipeDetail = {
  recipe: RecipeRow;
  ingredients: RecipeIngredientView[];
  /** Steps in order, each with its photos. */
  steps: RecipeStepWithPhotos[];
  origins: RecipeOriginRow[];
  themeIds: string[];
  photos: PhotoRow[];
  parent: RecipeLink | null;
  variants: RecipeLink[];
};

export type RecipeSummary = Pick<
  RecipeRow,
  | 'id'
  | 'title'
  | 'cuisine'
  | 'course'
  | 'tags'
  | 'prepMin'
  | 'cookMin'
  | 'restMin'
  | 'isFavorite'
  | 'parentRecipeId'
  | 'variantType'
  | 'createdAt'
  | 'updatedAt'
> & {
  /** Its other name (features/titles); null when there is none. */
  otherTitle: string | null;
  /** Title of the recipe this one is a variant of; null for an original. */
  parentTitle: string | null;
  coverUri: string | null;
  /** Small copy of the cover for lists; null until it is made. */
  coverThumbUri: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
  coverCropX: number | null;
  coverCropY: number | null;
  coverCropW: number | null;
  coverCropH: number | null;
};

export type RecipeFilter = {
  /** Matches title, local dish name and ingredient text. */
  search?: string;
  tag?: string;
  cuisine?: string;
  course?: string;
  spiceLevel?: SpiceLevel;
  /** Includes every place below it (Sardinia finds Gallura). */
  placeId?: string;
  themeId?: string;
  /** Only recipes that certainly fit every listed diet (unknown does not count). */
  dietIds?: readonly string[];
  /**
   * Per-portion limits. Recipes with too little nutrition data never pass a range:
   * the app cannot vouch for them.
   */
  ranges?: Partial<Record<MacroFilterKey, { min?: number; max?: number }>>;
};

type Clock = () => number;

/**
 * Write the child rows of a recipe (ingredients, steps with photos, origins, themes).
 * Returns step photo files that are no longer used.
 */
function insertChildren(db: AppDb, recipeId: string, input: RecipeInput, now: number): string[] {
  if (input.ingredients.length > 0) {
    db.insert(recipeIngredients)
      .values(
        input.ingredients.map((ingredient, index) => ({
          id: newId(),
          recipeId,
          ...ingredient,
          orderIndex: index,
        })),
      )
      .run();
  }
  const unusedPhotoUris = replaceSteps(db, recipeId, input.steps, now);
  if (input.origins.length > 0) {
    db.insert(recipeOrigins)
      .values(input.origins.map((origin) => ({ recipeId, ...origin, confirmed: true })))
      .run();
  }
  if (input.themeIds.length > 0) {
    db.insert(recipeThemes)
      .values(input.themeIds.map((themeId) => ({ recipeId, themeId })))
      .run();
  }
  return unusedPhotoUris;
}

/** Lines the ingredient list does not know yet get an ingredient of the user's own (ADR-0016). */
function withOwnFoods(
  db: AppDb,
  input: RecipeInput,
  language: string | null | undefined,
): RecipeInput {
  if (!isLanguage(language)) return input;
  const place = foodPlacer(db, language);
  return {
    ...input,
    ingredients: input.ingredients.map((line) =>
      line.ingredientId ? line : { ...line, ingredientId: place(line.rawText) },
    ),
  };
}

function recipeColumns(input: RecipeInput) {
  const { ingredients: _i, steps: _s, origins: _o, themeIds: _t, ...columns } = input;
  return columns;
}

export function createRecipe(
  db: AppDb,
  draft: RecipeInputDraft,
  options: {
    now?: Clock;
    parentRecipeId?: string;
    variantType?: VariantType;
    variantSummary?: string | null;
    /** UI language the recipe was written in. */
    languageOriginal?: string | null;
  } = {},
): string {
  const parsed = recipeInputSchema.parse(draft);
  const now = (options.now ?? Date.now)();
  const id = newId();
  db.transaction((tx) => {
    const input = withOwnFoods(tx, parsed, options.languageOriginal);
    tx.insert(recipes)
      .values({
        id,
        ...recipeColumns(input),
        sourceType: 'manual',
        languageOriginal: options.languageOriginal ?? null,
        parentRecipeId: options.parentRecipeId ?? null,
        variantType: options.variantType ?? null,
        variantSummary: options.variantSummary ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    // A new recipe has no steps yet, so saved step ids and photo ids in the input
    // (e.g. copied from a parent) are not reused.
    insertChildren(tx, id, input, now);
    refreshRecipeFacts(tx, [id]);
  });
  return id;
}

/**
 * Replaces all fields and child rows. Steps keep their ids and step photos travel with
 * the input; recipe photos are managed separately. Returns the photo files no longer
 * used, for the caller to delete once the transaction is committed.
 */
export function updateRecipe(
  db: AppDb,
  id: string,
  draft: RecipeInputDraft,
  options: { now?: Clock } = {},
): { removedPhotoUris: string[] } {
  const parsed = recipeInputSchema.parse(draft);
  const now = (options.now ?? Date.now)();
  return db.transaction((tx) => {
    const written = tx
      .select({ language: recipes.languageOriginal, title: recipes.title })
      .from(recipes)
      .where(eq(recipes.id, id))
      .get();
    const input = withOwnFoods(tx, parsed, written?.language);
    const updated = tx
      .update(recipes)
      .set({
        ...recipeColumns(input),
        // Names of the old title do not fit the new one.
        ...(written?.title === input.title ? {} : { titleNames: {} }),
        updatedAt: now,
        version: sql`${recipes.version} + 1`,
      })
      .where(eq(recipes.id, id))
      .returning({ id: recipes.id })
      .all();
    if (updated.length === 0) throw new Error(`Recipe not found: ${id}`);
    tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, id)).run();
    tx.delete(recipeOrigins).where(eq(recipeOrigins.recipeId, id)).run();
    tx.delete(recipeThemes).where(eq(recipeThemes.recipeId, id)).run();
    const removedPhotoUris = insertChildren(tx, id, input, now);
    refreshTranslatedTitles(tx, id, input.title);
    refreshRecipeFacts(tx, [id]);
    return { removedPhotoUris };
  });
}

export function setFavorite(db: AppDb, id: string | readonly string[], isFavorite: boolean): void {
  const ids = typeof id === 'string' ? [id] : [...id];
  db.update(recipes).set({ isFavorite }).where(inArray(recipes.id, ids)).run();
}

/**
 * Deletes a recipe and its child rows. Variants keep existing and lose the link.
 * Returns the local photo files the caller should delete from disk.
 */
export function deleteRecipe(db: AppDb, id: string): { photoUris: string[] } {
  return db.transaction((tx) => {
    const stepIds = tx
      .select({ id: recipeSteps.id })
      .from(recipeSteps)
      .where(eq(recipeSteps.recipeId, id))
      .all()
      .map((row) => row.id);
    const ownerMatch = or(
      and(eq(photos.ownerType, 'recipe'), eq(photos.ownerId, id)),
      stepIds.length > 0
        ? and(eq(photos.ownerType, 'step'), inArray(photos.ownerId, stepIds))
        : undefined,
    );
    const photoUris = tx
      .select({ uri: photos.uriLocal })
      .from(photos)
      .where(ownerMatch)
      .all()
      .map((row) => row.uri);
    tx.delete(photos).where(ownerMatch).run();
    tx.delete(recipes).where(eq(recipes.id, id)).run();
    return { photoUris };
  });
}

export function getRecipe(db: AppDb, id: string): RecipeDetail | null {
  const recipe = db.select().from(recipes).where(eq(recipes.id, id)).get();
  if (!recipe) return null;

  const parent = recipe.parentRecipeId
    ? (db
        .select({ id: recipes.id, title: recipes.title })
        .from(recipes)
        .where(eq(recipes.id, recipe.parentRecipeId))
        .get() ?? null)
    : null;

  return {
    recipe,
    ingredients: db
      .select({
        ...getTableColumns(recipeIngredients),
        densityGPerMl: ingredients.densityGPerMl,
        isLiquid: ingredients.isLiquid,
      })
      .from(recipeIngredients)
      .leftJoin(ingredients, eq(ingredients.id, recipeIngredients.ingredientId))
      .where(eq(recipeIngredients.recipeId, id))
      .orderBy(asc(recipeIngredients.orderIndex))
      .all(),
    steps: getStepsWithPhotos(db, id),
    origins: db.select().from(recipeOrigins).where(eq(recipeOrigins.recipeId, id)).all(),
    themeIds: db
      .select({ themeId: recipeThemes.themeId })
      .from(recipeThemes)
      .where(eq(recipeThemes.recipeId, id))
      .all()
      .map((row) => row.themeId),
    photos: db
      .select()
      .from(photos)
      .where(and(eq(photos.ownerType, 'recipe'), eq(photos.ownerId, id)))
      .orderBy(asc(photos.orderIndex), asc(photos.createdAt))
      .all(),
    parent,
    variants: db
      .select({ id: recipes.id, title: recipes.title })
      .from(recipes)
      .where(eq(recipes.parentRecipeId, id))
      .orderBy(asc(recipes.title))
      .all(),
  };
}

/** Turns a recipe back into form input, e.g. to edit it or copy it into a variant. */
export function toRecipeInput(detail: RecipeDetail): RecipeInput {
  const { recipe } = detail;
  return {
    title: recipe.title,
    description: recipe.description,
    servingsBase: recipe.servingsBase,
    yieldNote: recipe.yieldNote,
    cuisine: recipe.cuisine,
    course: recipe.course,
    tags: recipe.tags,
    difficulty: recipe.difficulty,
    spiceLevel: recipe.spiceLevel,
    prepMin: recipe.prepMin,
    cookMin: recipe.cookMin,
    restMin: recipe.restMin,
    notes: recipe.notes,
    goodToKnow: recipe.goodToKnow,
    sourceAttribution: recipe.sourceAttribution,
    dishLocalName: recipe.dishLocalName,
    wikidataId: recipe.wikidataId,
    appliances: recipe.appliances,
    ingredients: detail.ingredients.map((row) => ({
      ingredientId: row.ingredientId,
      rawText: row.rawText,
      quantity: row.quantity,
      unit: row.unit as RecipeInput['ingredients'][number]['unit'],
      preparation: row.preparation,
      groupLabel: row.groupLabel,
      optional: row.optional,
      scalingRule: row.scalingRule,
      alternatives: row.alternatives,
      includeInNutrition: row.includeInNutrition,
    })),
    steps: detail.steps.map((row) => ({
      id: row.id,
      text: row.text,
      temperatureC: row.temperatureC,
      durationSec: row.durationSec,
      timer: row.timer,
      photos: row.photos.map(toStepPhotoInput),
    })),
    origins: detail.origins.map((row) => ({ placeId: row.placeId, role: row.role })),
    themeIds: detail.themeIds,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function filterConditions(filter: RecipeFilter): SQL[] {
  const conditions: SQL[] = [];
  // SQLite refuses very long patterns; nobody types more than this.
  const search = filter.search?.trim().slice(0, 200);
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    conditions.push(sql`(
      ${recipes.title} LIKE ${pattern} ESCAPE '\\'
      OR ${recipes.dishLocalName} LIKE ${pattern} ESCAPE '\\'
      OR EXISTS (
        SELECT 1 FROM ${recipeIngredients}
        WHERE ${recipeIngredients.recipeId} = ${recipes.id}
          AND ${recipeIngredients.rawText} LIKE ${pattern} ESCAPE '\\'
      )
    )`);
  }
  if (filter.tag) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM json_each(${recipes.tags}) WHERE json_each.value = ${filter.tag})`,
    );
  }
  if (filter.cuisine) conditions.push(eq(recipes.cuisine, filter.cuisine));
  if (filter.course) conditions.push(eq(recipes.course, filter.course));
  if (filter.spiceLevel) conditions.push(eq(recipes.spiceLevel, filter.spiceLevel));
  if (filter.placeId) {
    // Not correlated with the outer row, so SQLite walks the place tree once per query
    // instead of once per recipe.
    conditions.push(sql`${recipes.id} IN (
      SELECT ${recipeOrigins.recipeId} FROM ${recipeOrigins}
      WHERE ${recipeOrigins.placeId} IN (
        WITH RECURSIVE sub(id) AS (
          SELECT ${filter.placeId}
          UNION ALL
          SELECT places.id FROM places JOIN sub ON places.parent_id = sub.id
        )
        SELECT id FROM sub
      )
    )`);
  }
  if (filter.themeId) {
    conditions.push(sql`EXISTS (
      SELECT 1 FROM ${recipeThemes}
      WHERE ${recipeThemes.recipeId} = ${recipes.id} AND ${recipeThemes.themeId} = ${filter.themeId}
    )`);
  }
  for (const dietId of filter.dietIds ?? []) {
    conditions.push(sql`EXISTS (
      SELECT 1 FROM ${recipeDiets}
      WHERE ${recipeDiets.recipeId} = ${recipes.id}
        AND ${recipeDiets.dietId} = ${dietId}
        AND ${recipeDiets.status} = 'compliant'
    )`);
  }
  const ranges = (
    Object.entries(filter.ranges ?? {}) as [MacroFilterKey, { min?: number; max?: number }][]
  ).filter(([, range]) => range.min !== undefined || range.max !== undefined);
  if (ranges.length > 0) {
    const limits = ranges.flatMap(([key, range]) => {
      const value = sql`json_extract(${recipeNutrition.perPortion}, ${`$.${key}`})`;
      return [
        ...(range.min !== undefined ? [sql`${value} >= ${range.min}`] : []),
        ...(range.max !== undefined ? [sql`${value} <= ${range.max}`] : []),
      ];
    });
    conditions.push(sql`EXISTS (
      SELECT 1 FROM ${recipeNutrition}
      WHERE ${recipeNutrition.recipeId} = ${recipes.id}
        AND ${recipeNutrition.completeness} >= ${MIN_COMPLETENESS}
        AND ${sql.join(limits, sql` AND `)}
    )`);
  }
  return conditions;
}

/**
 * Recipes for a list, favourites first, then by title. With `choice` every recipe carries both
 * of its names, the preferred one as its title.
 */
export function listRecipes(
  db: AppDb,
  filter: RecipeFilter = {},
  choice?: TitleChoice,
): RecipeSummary[] {
  const rows = db
    .select({
      id: recipes.id,
      title: recipes.title,
      otherTitle: sql<string | null>`NULL`,
      cuisine: recipes.cuisine,
      course: recipes.course,
      tags: recipes.tags,
      prepMin: recipes.prepMin,
      cookMin: recipes.cookMin,
      restMin: recipes.restMin,
      isFavorite: recipes.isFavorite,
      parentRecipeId: recipes.parentRecipeId,
      variantType: recipes.variantType,
      createdAt: recipes.createdAt,
      updatedAt: recipes.updatedAt,
      parentTitle: sql<
        string | null
      >`(SELECT p.title FROM recipes p WHERE p.id = ${recipes.parentRecipeId})`,
      coverUri: photos.uriLocal,
      coverThumbUri: photos.thumbUri,
      coverWidth: photos.width,
      coverHeight: photos.height,
      coverCropX: photos.cropX,
      coverCropY: photos.cropY,
      coverCropW: photos.cropW,
      coverCropH: photos.cropH,
    })
    .from(recipes)
    .leftJoin(photos, eq(photos.id, recipes.coverPhotoId))
    .where(and(...filterConditions(filter)))
    .orderBy(desc(recipes.isFavorite), sql`${recipes.title} COLLATE NOCASE`)
    .all();
  if (!choice) return rows;
  // Read on their own: most callers do not need them, and unpacking them for every row costs time.
  const names = new Map(
    db
      .select({
        id: recipes.id,
        title: recipes.title,
        dishLocalName: recipes.dishLocalName,
        languageOriginal: recipes.languageOriginal,
        titleNames: recipes.titleNames,
        saved: recipeTranslations.title,
      })
      .from(recipes)
      .leftJoin(
        recipeTranslations,
        and(
          eq(recipeTranslations.recipeId, recipes.id),
          eq(recipeTranslations.language, choice.language),
        ),
      )
      .all()
      .map((row) => [row.id, row]),
  );
  for (const row of rows) {
    const source = names.get(row.id);
    if (source) Object.assign(row, recipeTitles(source, source.saved, choice));
  }
  return rows.sort(
    (a, b) =>
      Number(b.isFavorite) - Number(a.isFavorite) ||
      a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
  );
}

/** Both names of some recipes, e.g. the variants of one. */
export function titlesOf(
  db: AppDb,
  ids: readonly string[],
  choice: TitleChoice,
): Map<string, RecipeTitles> {
  if (ids.length === 0) return new Map();
  return new Map(
    db
      .select({ recipe: recipes, saved: recipeTranslations.title })
      .from(recipes)
      .leftJoin(
        recipeTranslations,
        and(
          eq(recipeTranslations.recipeId, recipes.id),
          eq(recipeTranslations.language, choice.language),
        ),
      )
      .where(inArray(recipes.id, [...ids]))
      .all()
      .map(({ recipe, saved }) => [recipe.id, recipeTitles(recipe, saved, choice)]),
  );
}

export function pickRandomRecipeId(
  db: AppDb,
  filter: RecipeFilter = {},
  random: () => number = Math.random,
): string | null {
  const ids = db
    .select({ id: recipes.id })
    .from(recipes)
    .where(and(...filterConditions(filter)))
    .all();
  if (ids.length === 0) return null;
  const index = Math.min(ids.length - 1, Math.floor(random() * ids.length));
  return ids[index]?.id ?? null;
}

export type RecipeFacets = {
  tags: string[];
  cuisines: string[];
  courses: string[];
  /** The levels in use, mildest first. */
  spiceLevels: SpiceLevel[];
  themeIds: string[];
};

/** Distinct values the user has used so far, for filter chips and form suggestions. */
export function listRecipeFacets(db: AppDb): RecipeFacets {
  const distinctColumn = (column: typeof recipes.cuisine | typeof recipes.course) =>
    db
      .selectDistinct({ value: column })
      .from(recipes)
      .where(sql`${column} IS NOT NULL`)
      .orderBy(sql`${column} COLLATE NOCASE`)
      .all()
      .map((row) => row.value)
      .filter((value): value is string => value !== null);

  const tags = db
    .all<{ value: string }>(
      sql`SELECT DISTINCT json_each.value AS value FROM ${recipes}, json_each(${recipes.tags}) ORDER BY value COLLATE NOCASE`,
    )
    .map((row) => row.value);

  const themeIds = db
    .selectDistinct({ id: recipeThemes.themeId })
    .from(recipeThemes)
    .all()
    .map((row) => row.id);

  return {
    tags,
    cuisines: distinctColumn(recipes.cuisine),
    courses: distinctColumn(recipes.course),
    spiceLevels: db
      .selectDistinct({ level: recipes.spiceLevel })
      .from(recipes)
      .where(isNotNull(recipes.spiceLevel))
      .orderBy(recipes.spiceLevel)
      .all()
      .flatMap((row) => row.level ?? []),
    themeIds,
  };
}

/** Number of recipes without a parent, plus variants. Handy for empty states. */
export function countRecipes(db: AppDb): { originals: number; variants: number } {
  const originals = db
    .select({ n: sql<number>`count(*)` })
    .from(recipes)
    .where(isNull(recipes.parentRecipeId))
    .get();
  const all = db
    .select({ n: sql<number>`count(*)` })
    .from(recipes)
    .get();
  const originalsCount = originals?.n ?? 0;
  return { originals: originalsCount, variants: (all?.n ?? 0) - originalsCount };
}
