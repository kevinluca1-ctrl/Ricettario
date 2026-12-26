// Drizzle schema for the local SQLite database (docs/PLAN.md, Section 5).
// Some tables are schema only in Phase 1 (dish families, nutrition, diets):
// creating them now avoids painful migrations later.
import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  customType,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

import type { Language } from '../../i18n/languages';
import { tidyText, tidyTextMap, tidyValue } from '../../lib/tidyText';
import type {
  Allergen,
  CookingLevel,
  DietDefinitionType,
  DietFlag,
  DietStatus,
  Difficulty,
  BatchState,
  DraftKind,
  FeedbackStatus,
  SpiceLevel,
  I18nText,
  IngredientAlternative,
  Nutrients,
  OriginRole,
  OriginStatus,
  PhotoOwnerType,
  PhotoSource,
  PlaceLevel,
  RecipeAppliance,
  ScalingRule,
  SourceType,
  StorageLocation,
  StoreKind,
  ItemKind,
  TermKind,
  ThemeType,
  TrashKind,
  TrashPayload,
  VariantType,
} from './types';

const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();
/**
 * Text a person wrote or can edit. Extra spaces go when it is saved, whichever screen saves it
 * (ADR-0027). Ids, codes and file paths stay plain `text`.
 */
const prose = customType<{ data: string; driverData: string }>({
  dataType: () => 'text',
  toDriver: tidyText,
});
/** The same for texts inside JSON: names per language, alternatives. */
const proseJson = <T>(name: string) =>
  customType<{ data: T; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => JSON.stringify(tidyValue(value)),
    fromDriver: (value) => JSON.parse(value) as T,
  })(name);
/** Texts of a recipe with their translations; the keys are texts too. */
const translationMap = customType<{ data: Record<string, string>; driverData: string }>({
  dataType: () => 'text',
  toDriver: (value) => JSON.stringify(tidyTextMap(value)),
  fromDriver: (value) => JSON.parse(value) as Record<string, string>,
});
const bool = (name: string) => integer(name, { mode: 'boolean' });
/** Unix epoch milliseconds. */
const timestamp = (name: string) => integer(name);

// ---------- Ingredients (canonical dictionary) ----------

export const ingredients = sqliteTable('ingredients', {
  id: text('id').primaryKey(),
  names: proseJson<I18nText>('names').notNull(),
  synonyms: json<Partial<Record<string, string[]>>>('synonyms')
    .notNull()
    .default(sql`'{}'`),
  category: text('category').notNull(),
  defaultUnit: text('default_unit'),
  densityGPerMl: real('density_g_per_ml'),
  /** Measured by volume (milk, oil, wine): spoons and cups convert to ml, not grams. */
  isLiquid: bool('is_liquid').notNull().default(false),
  avgUnitWeightG: real('avg_unit_weight_g'),
  shelfLifeDaysDefault: integer('shelf_life_days_default'),
  barcodeLinks: json<string[]>('barcode_links')
    .notNull()
    .default(sql`'[]'`),
  dietFlags: json<DietFlag[]>('diet_flags')
    .notNull()
    .default(sql`'[]'`),
  allergens: json<Allergen[]>('allergens')
    .notNull()
    .default(sql`'[]'`),
  isSeeded: bool('is_seeded').notNull().default(false),
  /** Languages whose name was translated by the AI and not edited since (ADR-0016). */
  aiNames: json<string[]>('ai_names')
    .notNull()
    .default(sql`'[]'`),
});

// ---------- Term library (cuisines, courses, tags) ----------

/**
 * Recipes store term ids in `cuisine`, `course` and `tags`, so labels follow the
 * UI language. Seeded terms come with the app; custom terms are added by the user.
 */
export const terms = sqliteTable(
  'terms',
  {
    id: text('id').primaryKey(),
    kind: text('kind').$type<TermKind>().notNull(),
    group: text('group'),
    names: proseJson<I18nText>('names').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isSeeded: bool('is_seeded').notNull().default(false),
    isHidden: bool('is_hidden').notNull().default(false),
    /** Languages whose name was translated by the AI and not edited since (ADR-0016). */
    aiNames: json<string[]>('ai_names')
      .notNull()
      .default(sql`'[]'`),
  },
  (t) => [index('terms_kind_idx').on(t.kind)],
);

// ---------- Culinary atlas ----------

export const places = sqliteTable(
  'places',
  {
    id: text('id').primaryKey(),
    parentId: text('parent_id').references((): AnySQLiteColumn => places.id, {
      onDelete: 'cascade',
    }),
    level: text('level').$type<PlaceLevel>().notNull(),
    names: json<I18nText>('names').notNull(),
    isoCode: text('iso_code'),
    lat: real('lat'),
    lng: real('lng'),
    descriptionI18n: json<I18nText>('description_i18n'),
    isSeeded: bool('is_seeded').notNull().default(false),
  },
  (t) => [index('places_parent_idx').on(t.parentId)],
);

export const themes = sqliteTable('themes', {
  id: text('id').primaryKey(),
  type: text('type').$type<ThemeType>().notNull(),
  names: json<I18nText>('names').notNull(),
  descriptionI18n: json<I18nText>('description_i18n'),
  period: text('period'),
  months: json<number[]>('months'),
  placeId: text('place_id').references(() => places.id, { onDelete: 'set null' }),
  isSeeded: bool('is_seeded').notNull().default(false),
});

// ---------- Dish dictionary (smart entry, docs/PLAN.md 6.10) ----------

/**
 * Known dishes that typing a title can suggest from, offline. Cuisine and course are
 * term ids like on recipes. Seeded rows come with the app; the user may add own ones.
 */
export const dishes = sqliteTable('dishes', {
  id: text('id').primaryKey(),
  names: json<I18nText>('names').notNull(),
  /** Other spellings and names people type, any language. */
  aliases: json<string[]>('aliases')
    .notNull()
    .default(sql`'[]'`),
  cuisine: text('cuisine'),
  course: text('course'),
  placeId: text('place_id').references(() => places.id, { onDelete: 'set null' }),
  themeIds: json<string[]>('theme_ids')
    .notNull()
    .default(sql`'[]'`),
  difficulty: text('difficulty').$type<Difficulty>(),
  prepMin: integer('prep_min'),
  cookMin: integer('cook_min'),
  keyIngredientIds: json<string[]>('key_ingredient_ids')
    .notNull()
    .default(sql`'[]'`),
  wikidataId: text('wikidata_id'),
  isSeeded: bool('is_seeded').notNull().default(false),
});

// ---------- Dish families (schema only in Phase 1) ----------

export const dishFamilies = sqliteTable('dish_families', {
  id: text('id').primaryKey(),
  canonicalLabel: prose('canonical_label').notNull(),
  descriptionI18n: proseJson<I18nText>('description_i18n'),
  originStatus: text('origin_status').$type<OriginStatus>().notNull().default('unknown'),
  originNotesI18n: proseJson<I18nText>('origin_notes_i18n'),
});

// ---------- Diets (schema only in Phase 1) ----------

export const dietDefinitions = sqliteTable('diet_definitions', {
  id: text('id').primaryKey(),
  names: json<I18nText>('names').notNull(),
  type: text('type').$type<DietDefinitionType>().notNull(),
  excludedFlags: json<DietFlag[]>('excluded_flags')
    .notNull()
    .default(sql`'[]'`),
  thresholds: json<Record<string, { max?: number; min?: number }>>('thresholds')
    .notNull()
    .default(sql`'{}'`),
  descriptionI18n: json<I18nText>('description_i18n'),
});

// ---------- Recipes ----------

export const recipes = sqliteTable(
  'recipes',
  {
    id: text('id').primaryKey(),
    title: prose('title').notNull(),
    description: prose('description'),
    languageOriginal: text('language_original'),
    servingsBase: real('servings_base').notNull().default(4),
    yieldNote: prose('yield_note'),
    /** How much one serving is, in the user's words: "about 4 cookies". Never calculated with. */
    servingSize: prose('serving_size'),
    cuisine: text('cuisine'),
    course: text('course'),
    tags: json<string[]>('tags')
      .notNull()
      .default(sql`'[]'`),
    difficulty: text('difficulty').$type<Difficulty>(),
    /** Null: nothing said about it, which is not the same as mild. */
    spiceLevel: integer('spice_level').$type<SpiceLevel>(),
    prepMin: integer('prep_min'),
    cookMin: integer('cook_min'),
    restMin: integer('rest_min'),
    sourceType: text('source_type').$type<SourceType>().notNull().default('manual'),
    sourceRef: text('source_ref'),
    sourceAttribution: prose('source_attribution'),
    coverPhotoId: text('cover_photo_id'),
    isFavorite: bool('is_favorite').notNull().default(false),
    rating: integer('rating'),
    notes: prose('notes'),
    /** "Good to know": where the dish comes from, when it is eaten, what sets it apart. */
    goodToKnow: prose('good_to_know'),
    version: integer('version').notNull().default(1),
    parentRecipeId: text('parent_recipe_id').references((): AnySQLiteColumn => recipes.id, {
      onDelete: 'set null',
    }),
    variantType: text('variant_type').$type<VariantType>(),
    targetDietId: text('target_diet_id').references(() => dietDefinitions.id, {
      onDelete: 'set null',
    }),
    variantSummary: prose('variant_summary'),
    dishLocalName: prose('dish_local_name'),
    /** The title in other languages, for the second title (ADR-0023). Emptied when it changes. */
    titleNames: proseJson<Partial<Record<string, string>>>('title_names')
      .notNull()
      .default(sql`'{}'`),
    /** Wikidata item of the dish ("Q..."), when it was picked from Wikidata. */
    wikidataId: text('wikidata_id'),
    dishFamilyId: text('dish_family_id').references(() => dishFamilies.id, {
      onDelete: 'set null',
    }),
    appliances: json<RecipeAppliance[]>('appliances')
      .notNull()
      .default(sql`'[]'`),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (t) => [index('recipes_parent_idx').on(t.parentRecipeId)],
);

/**
 * A recipe in another language, beside the original (ADR-0016). `texts` maps each text of the
 * original to its translation, so after an edit only the changed texts are missing.
 */
export const recipeTranslations = sqliteTable(
  'recipe_translations',
  {
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    language: text('language').notNull(),
    /** The translated title on its own, for lists. Null while the title is not translated. */
    title: prose('title'),
    texts: translationMap('texts').notNull(),
    /** Written by the AI and saved without an edit. */
    fromAi: bool('from_ai').notNull().default(false),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.recipeId, t.language] })],
);

export const recipeIngredients = sqliteTable(
  'recipe_ingredients',
  {
    id: text('id').primaryKey(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    ingredientId: text('ingredient_id').references(() => ingredients.id, {
      onDelete: 'set null',
    }),
    rawText: prose('raw_text').notNull(),
    quantity: real('quantity'),
    unit: text('unit'),
    preparation: prose('preparation'),
    groupLabel: prose('group_label'),
    optional: bool('optional').notNull().default(false),
    orderIndex: integer('order_index').notNull(),
    scalingRule: text('scaling_rule').$type<ScalingRule>().notNull().default('linear'),
    alternatives: proseJson<IngredientAlternative[]>('alternatives')
      .notNull()
      .default(sql`'[]'`),
    /** Optional lines count towards nutrition only when this is set. */
    includeInNutrition: bool('include_in_nutrition').notNull().default(false),
  },
  (t) => [index('recipe_ingredients_recipe_idx').on(t.recipeId)],
);

export const recipeSteps = sqliteTable(
  'recipe_steps',
  {
    id: text('id').primaryKey(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    orderIndex: integer('order_index').notNull(),
    text: prose('text').notNull(),
    temperatureC: real('temperature_c'),
    durationSec: integer('duration_sec'),
    heatLevel: text('heat_level'),
    ingredientRefs: json<string[]>('ingredient_refs')
      .notNull()
      .default(sql`'[]'`),
    scienceNote: text('science_note'),
    timer: bool('timer').notNull().default(false),
  },
  (t) => [index('recipe_steps_recipe_idx').on(t.recipeId)],
);

/** Polymorphic owner (recipe, step, inventory scan), so no foreign key: repositories clean up. */
export const photos = sqliteTable(
  'photos',
  {
    id: text('id').primaryKey(),
    ownerType: text('owner_type').$type<PhotoOwnerType>().notNull(),
    ownerId: text('owner_id').notNull(),
    uriLocal: text('uri_local').notNull(),
    /** Small copy for lists ("photos/thumbs/<name>"); null until it is made. */
    thumbUri: text('thumb_uri'),
    uriRemote: text('uri_remote'),
    width: integer('width'),
    height: integer('height'),
    /** Non-destructive crop, normalised 0..1 of the image (null: centred default). */
    cropX: real('crop_x'),
    cropY: real('crop_y'),
    cropW: real('crop_w'),
    cropH: real('crop_h'),
    orderIndex: integer('order_index').notNull().default(0),
    /** Attribution for photos that are not the user's own (docs/SOURCES.md). */
    source: text('source').$type<PhotoSource>().notNull().default('own'),
    /** License short name as the source states it, e.g. "CC BY-SA 4.0". */
    license: text('license'),
    licenseUrl: text('license_url'),
    author: text('author'),
    /** Page the photo was taken from (Commons file page, recipe web page). */
    sourceUrl: text('source_url'),
    createdAt: timestamp('created_at').notNull(),
  },
  (t) => [index('photos_owner_idx').on(t.ownerType, t.ownerId)],
);

export const recipeOrigins = sqliteTable(
  'recipe_origins',
  {
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    placeId: text('place_id')
      .notNull()
      .references(() => places.id, { onDelete: 'cascade' }),
    role: text('role').$type<OriginRole>().notNull().default('primary'),
    confidence: real('confidence'),
    confirmed: bool('confirmed').notNull().default(true),
  },
  (t) => [
    primaryKey({ columns: [t.recipeId, t.placeId] }),
    index('recipe_origins_place_idx').on(t.placeId),
  ],
);

export const recipeThemes = sqliteTable(
  'recipe_themes',
  {
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    themeId: text('theme_id')
      .notNull()
      .references(() => themes.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.recipeId, t.themeId] }),
    index('recipe_themes_theme_idx').on(t.themeId),
  ],
);

// ---------- Schema only in Phase 1 ----------

export const dishFamilyMembers = sqliteTable('dish_family_members', {
  id: text('id').primaryKey(),
  dishFamilyId: text('dish_family_id')
    .notNull()
    .references(() => dishFamilies.id, { onDelete: 'cascade' }),
  localName: prose('local_name').notNull(),
  language: text('language'),
  placeId: text('place_id').references(() => places.id, { onDelete: 'set null' }),
  recipeId: text('recipe_id').references(() => recipes.id, { onDelete: 'set null' }),
  keyDifferencesI18n: proseJson<I18nText[]>('key_differences_i18n')
    .notNull()
    .default(sql`'[]'`),
  sources: json<string[]>('sources')
    .notNull()
    .default(sql`'[]'`),
});

export const originClaims = sqliteTable('origin_claims', {
  id: text('id').primaryKey(),
  dishFamilyId: text('dish_family_id').references(() => dishFamilies.id, { onDelete: 'cascade' }),
  recipeId: text('recipe_id').references(() => recipes.id, { onDelete: 'cascade' }),
  placeId: text('place_id')
    .notNull()
    .references(() => places.id, { onDelete: 'cascade' }),
  claimNoteI18n: proseJson<I18nText>('claim_note_i18n'),
  sources: json<string[]>('sources')
    .notNull()
    .default(sql`'[]'`),
});

export const ingredientNutrition = sqliteTable('ingredient_nutrition', {
  ingredientId: text('ingredient_id')
    .primaryKey()
    .references(() => ingredients.id, { onDelete: 'cascade' }),
  kcal: real('kcal'),
  proteinG: real('protein_g'),
  fatG: real('fat_g'),
  satFatG: real('sat_fat_g'),
  carbsG: real('carbs_g'),
  sugarG: real('sugar_g'),
  fiberG: real('fiber_g'),
  saltG: real('salt_g'),
  source: text('source'),
  sourceVersion: text('source_version'),
  isUserOverride: bool('is_user_override').notNull().default(false),
});

export const recipeNutrition = sqliteTable('recipe_nutrition', {
  recipeId: text('recipe_id')
    .primaryKey()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  perPortion: json<Nutrients>('per_portion').notNull(),
  perRecipe: json<Nutrients>('per_recipe').notNull(),
  completeness: real('completeness').notNull(),
  computedAt: timestamp('computed_at').notNull(),
});

export const recipeDiets = sqliteTable(
  'recipe_diets',
  {
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    dietId: text('diet_id')
      .notNull()
      .references(() => dietDefinitions.id, { onDelete: 'cascade' }),
    status: text('status').$type<DietStatus>().notNull(),
    reasons: json<string[]>('reasons')
      .notNull()
      .default(sql`'[]'`),
    userOverride: bool('user_override').notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.recipeId, t.dietId] })],
);

// ---------- Pantry and shopping (Phase 5 and 6) ----------

/** A home with its own stock and shopping list. "Household" in this app means non-food items. */
export const homes = sqliteTable('homes', {
  id: text('id').primaryKey(),
  /** Empty until the user names it: the first home is simply "Home". */
  name: prose('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').notNull(),
});

/** A fridge, freezer, pantry or spice rack in a home, for example the freezer in the basement. */
export const storagePlaces = sqliteTable(
  'storage_places',
  {
    id: text('id').primaryKey(),
    homeId: text('home_id')
      .notNull()
      .references(() => homes.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<StorageLocation>().notNull(),
    /** Own name; null shows the kind ("Fridge"). */
    name: prose('name'),
    /** Where in the home it stands, for example "Basement". */
    spot: prose('spot'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').notNull(),
  },
  (t) => [index('storage_places_home_idx').on(t.homeId)],
);

/** What is at home. The text is kept as written; `ingredientId` is the library food it was placed on. */
export const inventoryItems = sqliteTable(
  'inventory_items',
  {
    id: text('id').primaryKey(),
    ingredientId: text('ingredient_id').references(() => ingredients.id, {
      onDelete: 'set null',
    }),
    name: prose('name').notNull(),
    /** Null means "some, amount not noted". */
    quantity: real('quantity'),
    unit: text('unit'),
    /** Kind of the storage place, kept in step with it. */
    location: text('location').$type<StorageLocation>().notNull().default('pantry'),
    /** Null only until `ensureHomes` has placed it. */
    placeId: text('place_id').references(() => storagePlaces.id, { onDelete: 'cascade' }),
    /** ISO date, yyyy-mm-dd. */
    expiresOn: text('expires_on'),
    note: prose('note'),
    /** What was paid for this pack, euro cents; null when not noted. */
    priceCents: integer('price_cents'),
    /** Where it was bought. */
    storeId: text('store_id').references(() => stores.id, { onDelete: 'set null' }),
    /** The GTIN it was scanned from. */
    barcode: text('barcode'),
    kind: text('kind').$type<ItemKind>().notNull().default('food'),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (t) => [index('inventory_items_ingredient_idx').on(t.ingredientId)],
);

/** The shopping list: one row per food to buy, merged across recipes. */
export const shoppingItems = sqliteTable(
  'shopping_items',
  {
    id: text('id').primaryKey(),
    /** Each home has its own list. Null only until `ensureHomes` has placed it. */
    homeId: text('home_id').references(() => homes.id, { onDelete: 'cascade' }),
    ingredientId: text('ingredient_id').references(() => ingredients.id, {
      onDelete: 'set null',
    }),
    name: prose('name').notNull(),
    quantity: real('quantity'),
    unit: text('unit'),
    checked: bool('checked').notNull().default(false),
    /** What was actually bought when the line was checked off: the pack, not the need. */
    boughtQuantity: real('bought_quantity'),
    boughtUnit: text('bought_unit'),
    priceCents: integer('price_cents'),
    storeId: text('store_id').references(() => stores.id, { onDelete: 'set null' }),
    barcode: text('barcode'),
    kind: text('kind').$type<ItemKind>().notNull().default('food'),
    /** Recipes this line was added for. */
    recipeIds: json<string[]>('recipe_ids')
      .notNull()
      .default(sql`'[]'`),
    createdAt: timestamp('created_at').notNull(),
  },
  (t) => [index('shopping_items_ingredient_idx').on(t.ingredientId)],
);

// ---------- Barcodes ----------

/**
 * Products the user scanned: the answer of the product database kept for offline use, or what
 * the user typed for a code the database does not know. The user's choice of food wins.
 */
export const barcodeProducts = sqliteTable('barcode_products', {
  /** GTIN as 13 digits (14 for GTIN-14, 8 for EAN-8). */
  gtin: text('gtin').primaryKey(),
  name: prose('name').notNull(),
  brand: prose('brand'),
  ingredientId: text('ingredient_id').references(() => ingredients.id, { onDelete: 'set null' }),
  packQuantity: real('pack_quantity'),
  packUnit: text('pack_unit'),
  /** 'off' from Open Food Facts, 'user' typed by the user. */
  source: text('source').notNull().default('user'),
  updatedAt: timestamp('updated_at').notNull(),
});

// ---------- Stores and prices (Phase 8) ----------

/** Where the user shops: seeded chains and stores typed in by the user ("Wochenmarkt Heidelberg"). */
export const stores = sqliteTable('stores', {
  id: text('id').primaryKey(),
  name: prose('name').notNull(),
  kind: text('kind').$type<StoreKind>().notNull().default('other'),
  /** ISO country of a chain's home market; null for chains in several or typed-in stores. */
  country: text('country'),
  isHidden: bool('is_hidden').notNull().default(false),
  isFavorite: bool('is_favorite').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  isSeeded: bool('is_seeded').notNull().default(false),
});

/** One price the user entered: a pack of an ingredient at a store. Euro cents, no other currency. */
export const priceRecords = sqliteTable(
  'price_records',
  {
    id: text('id').primaryKey(),
    ingredientId: text('ingredient_id').references(() => ingredients.id, {
      onDelete: 'set null',
    }),
    /** The item as written on the list, for prices of foods the library does not know. */
    name: prose('name').notNull(),
    storeId: text('store_id').references(() => stores.id, { onDelete: 'set null' }),
    priceCents: integer('price_cents').notNull(),
    packQuantity: real('pack_quantity').notNull(),
    packUnit: text('pack_unit').notNull(),
    recordedAt: timestamp('recorded_at').notNull(),
  },
  (t) => [index('price_records_ingredient_idx').on(t.ingredientId)],
);

/**
 * Names the user linked to a food by hand (docs/adr/0008): "REWE Bio Rispentom." once linked to
 * Tomato is a tomato everywhere from then on. The key is the folded name.
 */
/** Short texts about a dish, place or theme (F35), one per subject and language. */
export const learnCards = sqliteTable('learn_cards', {
  /** `<subject>:<ref>:<language>`. */
  id: text('id').primaryKey(),
  text: prose('text').notNull(),
  /** Where the user looked it up; the AI gives none. */
  sources: text('sources').notNull().default(''),
  /** The user read and checked it. */
  reviewed: bool('reviewed').notNull().default(false),
  /** The text came from the AI (also after small edits). */
  fromAi: bool('from_ai').notNull().default(true),
  updatedAt: timestamp('updated_at').notNull(),
});

export const foodAisles = sqliteTable('food_aisles', {
  /** `<store or any>:<ingredient>`, so one food has one aisle per store. */
  id: text('id').primaryKey(),
  /** Null: true in every shop that has no aisle of its own for this food. */
  storeId: text('store_id').references(() => stores.id, { onDelete: 'cascade' }),
  ingredientId: text('ingredient_id')
    .notNull()
    .references(() => ingredients.id, { onDelete: 'cascade' }),
  aisle: text('aisle').notNull(),
});

export const ingredientSpellings = sqliteTable('ingredient_spellings', {
  key: text('key').primaryKey(),
  ingredientId: text('ingredient_id')
    .notNull()
    .references(() => ingredients.id, { onDelete: 'cascade' }),
  learnedAt: timestamp('learned_at').notNull(),
});

// ---------- Profile (Phase 12): about the user, on this phone only ----------

/** One row (id "me"). The photo is in `photos` with owner type "profile". */
export const userProfile = sqliteTable('user_profile', {
  id: text('id').primaryKey(),
  name: prose('name').notNull().default(''),
  about: prose('about').notNull().default(''),
  /** ISO 3166-1 code in capitals, for example "DE". */
  homeCountry: text('home_country'),
  originCountry: text('origin_country'),
  /** Region of the atlas inside the country of origin. */
  originPlaceId: text('origin_place_id').references(() => places.id, { onDelete: 'set null' }),
  languages: json<Language[]>('languages')
    .notNull()
    .default(sql`'[]'`),
  /** Term ids of favourite cuisines. */
  cuisines: json<string[]>('cuisines')
    .notNull()
    .default(sql`'[]'`),
  level: text('level').$type<CookingLevel>(),
  /** Put the name on shared PDFs. */
  nameOnPdf: bool('name_on_pdf').notNull().default(false),
  updatedAt: timestamp('updated_at').notNull(),
});

/** The user's ten best recipes in their order; not the same as the star, which has no limit. */
export const topRecipes = sqliteTable('top_recipes', {
  recipeId: text('recipe_id')
    .primaryKey()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  sortOrder: integer('sort_order').notNull().default(0),
  addedAt: timestamp('added_at').notNull(),
});

// ---------- Discover (Phase 14) ----------

/**
 * A collection the user made: a rule over cuisines, courses, foods, time and diets, or recipes
 * picked by hand. Recipe ids are kept when a recipe goes to the bin, so restoring brings it back.
 */
export const myCollections = sqliteTable('my_collections', {
  id: text('id').primaryKey(),
  name: prose('name').notNull(),
  kind: text('kind').$type<'rule' | 'picked'>().notNull(),
  cuisines: json<string[]>('cuisines')
    .notNull()
    .default(sql`'[]'`),
  courses: json<string[]>('courses')
    .notNull()
    .default(sql`'[]'`),
  ingredientIds: json<string[]>('ingredient_ids')
    .notNull()
    .default(sql`'[]'`),
  maxMinutes: integer('max_minutes'),
  dietIds: json<string[]>('diet_ids')
    .notNull()
    .default(sql`'[]'`),
  recipeIds: json<string[]>('recipe_ids')
    .notNull()
    .default(sql`'[]'`),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
});

// ---------- Recycle bin ----------

/**
 * What the user deleted, whole, until it is restored or 30 days have passed (ADR-0018). The rows
 * themselves are gone from their tables, so no list, search or total can count them by accident.
 */
export const trashItems = sqliteTable('trash_items', {
  id: text('id').primaryKey(),
  kind: text('kind').$type<TrashKind>().notNull(),
  /** What it was called, for the list in the bin. */
  title: text('title').notNull(),
  payload: json<TrashPayload>('payload').notNull(),
  deletedAt: timestamp('deleted_at').notNull(),
});

// ---------- Unfinished work ----------

/**
 * What was typed or read and not saved yet (docs/adr/0037). It is written while the user works,
 * so closing the app loses nothing, and stays on this phone until it is saved or thrown away.
 * The payload is read tolerantly (features/drafts), so a draft survives an app update.
 */
export const recipeDrafts = sqliteTable(
  'recipe_drafts',
  {
    /** `edit:<recipe>` and `translation:<recipe>:<language>`: one per recipe; else a new id. */
    id: text('id').primaryKey(),
    kind: text('kind').$type<DraftKind>().notNull(),
    /** The recipe it belongs to; a draft of a deleted recipe goes with it. */
    recipeId: text('recipe_id').references(() => recipes.id, { onDelete: 'cascade' }),
    /** For the list of drafts; empty until there is a name. */
    title: prose('title').notNull(),
    payload: text('payload').notNull(),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
    /** One of several recipes collected at once: its place among them, else null. */
    batchPosition: integer('batch_position'),
    batchState: text('batch_state').$type<BatchState>(),
    /** Why it could not be read. */
    batchProblem: text('batch_problem'),
  },
  (t) => [index('recipe_drafts_recipe_idx').on(t.recipeId)],
);

/** Feedback somebody gave with this phone (docs/adr/0042). Not in a backup. */
export const feedback = sqliteTable('feedback', {
  /** Goes along when it is sent, so that a second try is recognized. */
  id: text('id').primaryKey(),
  /** The person's own words. They never leave the phone except for the summary. */
  said: text('said').notNull(),
  /** Help topic of the page it is about. */
  page: text('page'),
  status: text('status').$type<FeedbackStatus>().notNull(),
  /** As the person read and confirmed it. */
  title: text('title').notNull().default(''),
  payload: text('payload').notNull().default(''),
  /** Its number on the project page. */
  issue: integer('issue'),
  /** The version it was done in. */
  version: text('version'),
  /** The app has said that it is done. */
  told: integer('told', { mode: 'boolean' }).notNull().default(false),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
});

// ---------- App bookkeeping ----------

/** Small key/value table, e.g. the version of the seed data already loaded. */
export const appMeta = sqliteTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

/**
 * Answers of online lookups (Wikidata), kept so a dish name is looked up once.
 * A cache: not backed up, safe to clear.
 */
export const onlineLookups = sqliteTable('online_lookups', {
  key: text('key').primaryKey(),
  payload: text('payload').notNull(),
  fetchedAt: timestamp('fetched_at').notNull(),
});
