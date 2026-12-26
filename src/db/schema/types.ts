// Shared column value types. Relative imports only: drizzle-kit loads these files too.
import type { Language } from '../../i18n/languages';

/** Text stored in several languages. `local` holds a dialect or local form (e.g. Sardinian). */
export type I18nText = Partial<Record<Language, string>> & { local?: string };

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** From lots of pepper or paprika (1) to Carolina Reaper (5). Set by the user, never by the AI. */
export const SPICE_LEVELS = [1, 2, 3, 4, 5] as const;
export type SpiceLevel = (typeof SPICE_LEVELS)[number];

/** How the user describes their own cooking; shown in the profile only. */
export const COOKING_LEVELS = ['beginner', 'regular', 'expert'] as const;
export type CookingLevel = (typeof COOKING_LEVELS)[number];

export const SOURCE_TYPES = ['manual', 'photo_text', 'pdf', 'docx', 'url', 'dish_photo'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const VARIANT_TYPES = ['regional', 'dietary', 'personal'] as const;
export type VariantType = (typeof VARIANT_TYPES)[number];

export const SCALING_RULES = ['linear', 'sublinear', 'fixed', 'to_taste'] as const;
export type ScalingRule = (typeof SCALING_RULES)[number];

export const STORAGE_LOCATIONS = ['fridge', 'freezer', 'pantry', 'spices'] as const;
export type StorageLocation = (typeof STORAGE_LOCATIONS)[number];

/** Food, or consumables for the home that are not food (cleaning, toilet paper, batteries). */
export const ITEM_KINDS = ['food', 'household'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const STORE_KINDS = ['supermarket', 'discount', 'drugstore', 'market', 'other'] as const;
export type StoreKind = (typeof STORE_KINDS)[number];

export const PHOTO_OWNER_TYPES = ['recipe', 'step', 'inventory_scan', 'profile'] as const;
export type PhotoOwnerType = (typeof PHOTO_OWNER_TYPES)[number];

/**
 * Where a photo comes from: taken or picked by the user, a free-licensed Wikimedia
 * Commons file, an image from an imported recipe, or a labelled AI illustration.
 */
export const PHOTO_SOURCES = ['own', 'wikimedia', 'import', 'ai_illustration'] as const;
export type PhotoSource = (typeof PHOTO_SOURCES)[number];

export const PLACE_LEVELS = ['country', 'region', 'province_area', 'city_town'] as const;
export type PlaceLevel = (typeof PLACE_LEVELS)[number];

export const ORIGIN_ROLES = ['primary', 'variant_of', 'popular_in'] as const;
export type OriginRole = (typeof ORIGIN_ROLES)[number];

export const THEME_TYPES = [
  'historical',
  'seasonal',
  'festival',
  'occasion',
  'dietary_tradition',
] as const;
export type ThemeType = (typeof THEME_TYPES)[number];

export const DIET_FLAGS = [
  'animal_origin',
  'meat',
  'fish',
  'dairy',
  'egg',
  'honey',
  'gluten',
  'lactose',
  'added_sugar',
] as const;
export type DietFlag = (typeof DIET_FLAGS)[number];

/** The 14 EU allergens (Regulation 1169/2011, Annex II). */
export const ALLERGENS = [
  'gluten',
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soy',
  'milk',
  'nuts',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
  'lupin',
  'molluscs',
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export const DIET_STATUSES = ['compliant', 'not_compliant', 'unknown'] as const;
export type DietStatus = (typeof DIET_STATUSES)[number];

export const DIET_DEFINITION_TYPES = ['exclusion', 'macro_threshold', 'mixed'] as const;
export type DietDefinitionType = (typeof DIET_DEFINITION_TYPES)[number];

export const ORIGIN_STATUSES = ['agreed', 'disputed', 'unknown'] as const;
export type OriginStatus = (typeof ORIGIN_STATUSES)[number];

export type Nutrients = {
  kcal: number;
  proteinG: number;
  fatG: number;
  satFatG: number;
  carbsG: number;
  sugarG: number;
  fiberG: number;
  saltG: number;
};

export const TERM_KINDS = ['cuisine', 'course', 'tag', 'appliance'] as const;
export type TermKind = (typeof TERM_KINDS)[number];

/** The sub categories of the tag library, in the order the picker shows them (docs/adr/0040). */
export const TAG_GROUPS = [
  'effort',
  'occasion',
  'feast',
  'season',
  'technique',
  'character',
  'main_ingredient',
  'history',
] as const;
export type TagGroup = (typeof TAG_GROUPS)[number];

/** Another ingredient that can replace a recipe line ("or long grain rice"). Same amount. */
export type IngredientAlternative = { ingredientId: string | null; rawText: string };

/** Groups of the equipment library. Basic kitchen items are not in it on purpose. */
export const APPLIANCE_GROUPS = ['heat', 'electric', 'baking', 'tools'] as const;
export type ApplianceGroup = (typeof APPLIANCE_GROUPS)[number];

/** Special equipment a recipe needs, optional or replaceable by alternatives. */
export type RecipeAppliance = { termId: string; optional: boolean; alternatives: string[] };

/** Unfinished work: a new recipe, changes to one, an import to check, a translation. */
export const DRAFT_KINDS = ['new', 'edit', 'import', 'translation'] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

/**
 * How far one of several recipes collected at once has come (docs/adr/0041). That one is being
 * read right now is not stored: when the app closes meanwhile, it waits again.
 */
export const BATCH_STATES = ['collecting', 'waiting', 'read', 'failed'] as const;
export type BatchState = (typeof BATCH_STATES)[number];

/**
 * Feedback to the project (docs/adr/0042): being said, read and confirmed but not sent yet, sent,
 * and what became of it.
 */
export const FEEDBACK_STATUSES = ['draft', 'confirmed', 'sent', 'done', 'declined'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** What can lie in the recycle bin. */
export const TRASH_KINDS = [
  'recipe',
  'stock',
  'shopping',
  'photo',
  'food',
  'store',
  'price',
  'home',
  'place',
] as const;
export type TrashKind = (typeof TRASH_KINDS)[number];

/** A deleted thing with everything that belonged to it. */
export type TrashPayload = {
  /** Rows by SQL table name, parents before their children. */
  tables: { name: string; rows: Record<string, unknown>[] }[];
  /** Rows elsewhere that pointed to it and lost the link: put back with it. */
  links: { table: string; column: string; ids: string[]; to: string }[];
  /** The photo was the cover of its recipe. */
  wasCover?: boolean;
};
