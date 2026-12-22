// The two names of a recipe (ADR-0023): the title in the language of the app, and the name the
// dish has at home. Both are always shown, the preferred one large. When they are the same word
// there is only one. Pure.
import { DISH_SEED, type DishSeed } from '@/db/seed/dishes';
import { normalizeName } from '@/features/suggestions/match';
import type { Language } from '@/i18n/languages';

export const TITLE_FIRST = ['translated', 'local'] as const;
export type TitleFirst = (typeof TITLE_FIRST)[number];
export type TitleChoice = { language: Language; first: TitleFirst };

export type TitleSource = {
  /** As written by the user. */
  title: string;
  dishLocalName: string | null;
  languageOriginal: string | null;
  /** Names the AI gave, by language. */
  titleNames: Readonly<Partial<Record<string, string>>>;
};

export type RecipeTitles = {
  title: string;
  /** The other name; null when there is none or it is the same. */
  otherTitle: string | null;
};

let byName: Map<string, DishSeed | null> | null = null;

/** The dish of the built-in list with exactly this name or alias; null when two dishes share it. */
export function dishNamed(title: string): DishSeed | null {
  if (!byName) {
    byName = new Map();
    for (const dish of DISH_SEED) {
      const names = [...Object.values(dish.names), ...dish.aliases].flatMap((name) =>
        name ? normalizeName(name) : [],
      );
      for (const name of new Set(names)) byName.set(name, byName.has(name) ? null : dish);
    }
  }
  return byName.get(normalizeName(title)) ?? null;
}

/** Kitchens whose own language the list has a name in. */
const HOME_LANGUAGE: Readonly<Partial<Record<string, Language>>> = {
  'cuisine.italian': 'it',
  'cuisine.german': 'de',
  'cuisine.british_irish': 'en',
  'cuisine.american': 'en',
};

function localNameOf(dish: DishSeed): string | undefined {
  const home = HOME_LANGUAGE[dish.cuisine ?? ''];
  return dish.names.local ?? (home && dish.names[home]);
}

/** `translated` is the title of a translation the user saved, which always wins. */
export function recipeTitles(
  source: TitleSource,
  translated: string | null | undefined,
  { language, first }: TitleChoice,
): RecipeTitles {
  const dish = dishNamed(source.title);
  const own = normalizeName(source.title);
  // "Carbonara" is what the user calls their "Spaghetti alla carbonara": the list never makes the
  // name they chose longer, and a short name of unknown language is taken as theirs.
  const nickname =
    dish !== null && !Object.values(dish.names).some((name) => name && normalizeName(name) === own);
  const listed = (name: string | undefined) =>
    name && nickname && normalizeName(name).includes(own) ? source.title : name;
  const known =
    source.languageOriginal === language || (nickname && source.languageOriginal === null);
  const here =
    translated?.trim() && source.languageOriginal !== language
      ? translated.trim()
      : (known ? null : listed(dish?.names[language]) || source.titleNames[language]) ||
        source.title;
  const local = source.dishLocalName?.trim() || (dish && listed(localNameOf(dish))) || source.title;
  const [title, otherTitle] = first === 'translated' ? [here, local] : [local, here];
  return {
    title,
    otherTitle: normalizeName(title) === normalizeName(otherTitle) ? null : otherTitle,
  };
}

/** Every name a recipe can be searched by, whatever the setting. */
export function allTitles(source: TitleSource, translated: readonly string[]): string[] {
  const dish = dishNamed(source.title);
  return [
    ...new Set([
      source.title,
      ...translated,
      ...(source.dishLocalName ? [source.dishLocalName] : []),
      ...Object.values(source.titleNames).flatMap((name) => name ?? []),
      ...(dish
        ? [...Object.values(dish.names).flatMap((name) => name ?? []), ...dish.aliases]
        : []),
    ]),
  ];
}

/** Whether the AI is needed to have the title in this language. */
export function needsTitle(
  source: TitleSource,
  translated: string | null | undefined,
  language: Language,
): boolean {
  return (
    source.languageOriginal !== language &&
    !translated?.trim() &&
    !source.titleNames[language]?.trim() &&
    dishNamed(source.title) === null
  );
}
