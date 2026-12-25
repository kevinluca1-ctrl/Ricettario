// What the search bar finds besides recipes: settings, actions and library entries
// (ingredients, places, themes). Each result says where it leads; the screen carries it out.
// Pure. The words people may type are in all three languages, whatever the UI language is.
import { settingsHref, type SettingsHref } from '@/features/settings/sections';

import { scoreFields, wordsOf } from './text';

export type AppTarget =
  | {
      type: 'route';
      href:
        | SettingsHref
        | '/guide'
        | '/(tabs)/pantry'
        | '/(tabs)/discover'
        | '/discover/arrange'
        | '/discover/collections'
        | '/pantry/shelf'
        | '/pantry/dictate'
        | '/privacy'
        | '/profile'
        | '/trash'
        | '/pantry/homes'
        | '/tour'
        | '/recipe/new'
        | '/recipe/import'
        | '/recipe/import?start=dictate'
        | '/recipe/recognize'
        | '/pantry/scan'
        | '/pantry/receipt'
        | '/pantry/prices';
    }
  | { type: 'random' }
  | { type: 'nutritionFilter' }
  | { type: 'ingredient'; name: string }
  | { type: 'place'; id: string }
  | { type: 'theme'; id: string };

export type AppEntryDef = {
  id: string;
  kind: 'setting' | 'action';
  /** Icon name of the icon set the app uses (react-native-paper, Material Community). */
  icon: string;
  target: AppTarget;
  /** Words it may be searched by, in German, English and Italian. */
  keywords: readonly string[];
};

export const APP_ENTRIES: readonly AppEntryDef[] = [
  {
    id: 'language',
    kind: 'setting',
    icon: 'translate',
    target: { type: 'route', href: settingsHref('display') },
    keywords: [
      'sprache',
      'language',
      'lingua',
      'deutsch',
      'english',
      'italiano',
      'englisch',
      'italienisch',
    ],
  },
  {
    id: 'units',
    kind: 'setting',
    icon: 'scale-balance',
    target: { type: 'route', href: settingsHref('display') },
    keywords: [
      'einheiten',
      'units',
      'unita',
      'metrisch',
      'metric',
      'imperial',
      'gramm',
      'cups',
      'fahrenheit',
      'celsius',
      'ounces',
      'unzen',
      'once',
      'tassen',
    ],
  },
  {
    id: 'wwPoints',
    kind: 'setting',
    icon: 'numeric',
    target: { type: 'route', href: settingsHref('display') },
    keywords: ['ww', 'points', 'punkte', 'punti', 'weight watchers', 'smartpoints', 'diat', 'diet'],
  },
  {
    id: 'onlineSuggestions',
    kind: 'setting',
    icon: 'web',
    target: { type: 'route', href: settingsHref('online') },
    keywords: [
      'online',
      'wikidata',
      'vorschlage',
      'suggestions',
      'suggerimenti',
      'internet',
      'datenschutz',
      'privacy',
    ],
  },
  {
    id: 'aiOnImport',
    kind: 'setting',
    icon: 'creation-outline',
    target: { type: 'route', href: settingsHref('online') },
    keywords: [
      'ki',
      'ai',
      'ia',
      'intelligenza artificiale',
      'kunstliche intelligenz',
      'import',
      'themealdb',
      'anreichern',
      'enrich',
    ],
  },
  {
    id: 'account',
    kind: 'setting',
    icon: 'account-outline',
    target: { type: 'route', href: settingsHref('online') },
    keywords: [
      'konto',
      'account',
      'login',
      'anmelden',
      'abmelden',
      'accedi',
      'esci',
      'sign in',
      'sign out',
      'logout',
      'email',
      'e-mail',
      'code',
    ],
  },
  {
    id: 'backup',
    kind: 'setting',
    icon: 'backup-restore',
    target: { type: 'route', href: settingsHref('data') },
    keywords: [
      'sicherung',
      'backup',
      'wiederherstellen',
      'restore',
      'ripristina',
      'copia',
      'automatisch',
      'automatic',
      'automatico',
      'google drive',
      'onedrive',
      'cloud',
      'exportieren',
      'export',
      'esporta',
      'datei',
      'file',
    ],
  },
  {
    id: 'photoHealth',
    kind: 'setting',
    icon: 'image-sync-outline',
    target: { type: 'route', href: settingsHref('data') },
    keywords: [
      'fotos',
      'photos',
      'foto',
      'vorschaubilder',
      'thumbnails',
      'miniature',
      'reparieren',
      'repair',
      'ripara',
      'diagnose',
      'bilder',
    ],
  },
  {
    id: 'about',
    kind: 'setting',
    icon: 'information-outline',
    target: { type: 'route', href: settingsHref('about') },
    keywords: [
      'version',
      'info',
      'uber',
      'about',
      'informazioni',
      'lizenzen',
      'licenses',
      'licenze',
    ],
  },
  {
    id: 'titleFirst',
    kind: 'setting',
    icon: 'format-title',
    target: { type: 'route', href: settingsHref('display') },
    keywords: ['titel', 'title', 'titolo', 'originalname', 'original', 'originale', 'ubersetzung'],
  },
  {
    id: 'ingredientPills',
    kind: 'setting',
    icon: 'carrot',
    target: { type: 'route', href: settingsHref('display') },
    keywords: ['markieren', 'hervorheben', 'highlight', 'pills', 'evidenzia', 'schritte', 'steps'],
  },
  {
    id: 'guide',
    kind: 'setting',
    icon: 'school-outline',
    target: { type: 'route', href: '/guide' },
    keywords: ['hilfe', 'help', 'aiuto', 'anleitung', 'tutorial', 'guide', 'guida', 'lernen'],
  },
  {
    id: 'tour',
    kind: 'setting',
    icon: 'map-marker-path',
    target: { type: 'route', href: '/tour' },
    keywords: ['rundgang', 'anleitung', 'tutorial', 'tour', 'guide', 'guida', 'giro'],
  },
  {
    id: 'homes',
    kind: 'setting',
    icon: 'home-outline',
    target: { type: 'route', href: '/pantry/homes' },
    keywords: [
      'zuhause',
      'haushalt',
      'wohnung',
      'keller',
      'kuhlschrank',
      'gefrierschrank',
      'household',
      'basement',
      'freezer',
      'storage',
      'casa',
      'cantina',
      'congelatore',
    ],
  },
  {
    id: 'trash',
    kind: 'setting',
    icon: 'delete-outline',
    target: { type: 'route', href: '/trash' },
    keywords: [
      'papierkorb',
      'geloscht',
      'wiederherstellen',
      'recycle bin',
      'trash',
      'deleted',
      'restore',
      'cestino',
      'eliminati',
      'ripristina',
    ],
  },
  {
    id: 'profile',
    kind: 'setting',
    icon: 'account-outline',
    target: { type: 'route', href: '/profile' },
    keywords: [
      'profil',
      'profile',
      'profilo',
      'uber mich',
      'about me',
      'su di me',
      'name',
      'nome',
      'herkunft',
      'country',
      'paese',
      'top 10',
      'lieblingsrezepte',
      'favorite recipes',
      'ricette preferite',
    ],
  },
  {
    id: 'privacy',
    kind: 'setting',
    icon: 'shield-lock-outline',
    target: { type: 'route', href: '/privacy' },
    keywords: ['datenschutz', 'daten', 'privacy', 'data', 'dati', 'riservatezza'],
  },
  {
    id: 'dietProfile',
    kind: 'setting',
    icon: 'food-apple-outline',
    target: { type: 'route', href: settingsHref('food') },
    keywords: [
      'ernahrung',
      'diat',
      'allergie',
      'allergene',
      'unvertraglichkeit',
      'diet',
      'allergy',
      'allergens',
      'dieta',
      'allergia',
      'allergeni',
      'intolleranza',
    ],
  },
  {
    id: 'discoverArrange',
    kind: 'setting',
    icon: 'tune-variant',
    target: { type: 'route', href: '/discover/arrange' },
    keywords: ['entdecken anpassen', 'customize discover', 'personalizza scopri'],
  },
  {
    id: 'discoverCollections',
    kind: 'action',
    icon: 'bookmark-outline',
    target: { type: 'route', href: '/discover/collections' },
    keywords: ['sammlung', 'collection', 'raccolta', 'küchen der welt', 'cuisines'],
  },
  {
    id: 'discover',
    kind: 'action',
    icon: 'compass-outline',
    target: { type: 'route', href: '/(tabs)/discover' },
    keywords: [
      'entdecken',
      'discover',
      'scopri',
      'saison',
      'season',
      'stagione',
      'atlas',
      'atlante',
      'sammlungen',
      'collections',
      'raccolte',
      'was koche ich',
      'what can i cook',
      'cosa cucino',
      'ideen',
      'ideas',
      'idee',
    ],
  },
  {
    id: 'aiDiet',
    kind: 'setting',
    icon: 'food-apple-outline',
    target: { type: 'route', href: settingsHref('online') },
    keywords: [
      'einwilligung',
      'zustimmung',
      'allergien ki',
      'consent',
      'allergies ai',
      'consenso',
      'allergie ia',
      'datenschutz',
    ],
  },
  {
    id: 'speechService',
    kind: 'setting',
    icon: 'microphone-outline',
    target: { type: 'route', href: settingsHref('online') },
    keywords: ['sprache', 'speech', 'voce', 'mikrofon', 'microphone', 'microfono', 'datenschutz'],
  },
  {
    id: 'dictateStock',
    kind: 'action',
    icon: 'microphone-outline',
    target: { type: 'route', href: '/pantry/dictate' },
    keywords: ['diktieren', 'dictate', 'dettare', 'sprechen', 'speak', 'parlare', 'inventur'],
  },
  {
    id: 'shelfPhoto',
    kind: 'action',
    icon: 'camera-outline',
    target: { type: 'route', href: '/pantry/shelf' },
    keywords: [
      'foto',
      'photo',
      'kuhlschrank',
      'regal',
      'fridge',
      'shelf',
      'frigorifero',
      'scaffale',
    ],
  },
  {
    id: 'pantry',
    kind: 'action',
    icon: 'fridge-outline',
    target: { type: 'route', href: '/(tabs)/pantry' },
    keywords: [
      'vorrat',
      'pantry',
      'dispensa',
      'kuhlschrank',
      'fridge',
      'frigorifero',
      'zuhause',
      'at home',
      'in casa',
      'haltbar',
      'ablauf',
      'expiry',
      'expires',
      'scadenza',
      'inventar',
      'inventory',
      'inventario',
    ],
  },
  {
    id: 'shopping',
    kind: 'action',
    icon: 'cart-outline',
    target: { type: 'route', href: '/(tabs)/pantry' },
    keywords: [
      'einkauf',
      'einkaufsliste',
      'einkaufen',
      'shopping',
      'shopping list',
      'spesa',
      'lista della spesa',
      'groceries',
      'supermarkt',
      'supermarket',
      'kaufen',
      'buy',
      'comprare',
    ],
  },
  {
    id: 'scanBarcode',
    kind: 'action',
    icon: 'barcode-scan',
    target: { type: 'route', href: '/pantry/scan' },
    keywords: [
      'barcode',
      'scan',
      'scanner',
      'scannen',
      'strichcode',
      'ean',
      'codice a barre',
      'scansiona',
      'kamera',
      'camera',
    ],
  },
  {
    id: 'importReceipt',
    kind: 'action',
    icon: 'receipt-text-outline',
    target: { type: 'route', href: '/pantry/receipt' },
    keywords: [
      'kassenbon',
      'bon',
      'beleg',
      'receipt',
      'scontrino',
      'einkauf importieren',
      'import receipt',
      'importa scontrino',
      'preise',
      'prices',
      'prezzi',
    ],
  },
  {
    id: 'prices',
    kind: 'action',
    icon: 'tag-multiple-outline',
    target: { type: 'route', href: '/pantry/prices' },
    keywords: ['preise', 'prices', 'prezzi', 'geschäfte', 'stores', 'negozi', 'price history'],
  },
  {
    id: 'newRecipe',
    kind: 'action',
    icon: 'plus',
    target: { type: 'route', href: '/recipe/import' },
    keywords: [
      'neu',
      'new',
      'nuovo',
      'nuova',
      'hinzufugen',
      'add',
      'aggiungi',
      'erstellen',
      'create',
      'crea',
      'rezept',
      'recipe',
      'ricetta',
      'schreiben',
    ],
  },
  {
    id: 'dictateRecipe',
    kind: 'action',
    icon: 'microphone-outline',
    target: { type: 'route', href: '/recipe/import?start=dictate' },
    keywords: ['diktieren', 'dictate', 'dettare', 'sprechen', 'speak', 'parlare', 'rezept'],
  },
  {
    id: 'importWeb',
    kind: 'action',
    icon: 'link-variant',
    target: { type: 'route', href: '/recipe/import' },
    keywords: [
      'import',
      'importieren',
      'importa',
      'link',
      'url',
      'website',
      'webseite',
      'sito',
      'pdf',
      'word',
      'scan',
      'scannen',
      'themealdb',
      'teilen',
      'share',
      'condividi',
      'whatsapp',
    ],
  },
  {
    id: 'recognize',
    kind: 'action',
    icon: 'camera-outline',
    target: { type: 'route', href: '/recipe/recognize' },
    keywords: [
      'erkennen',
      'recognize',
      'riconosci',
      'kamera',
      'camera',
      'fotocamera',
      'foto',
      'photo',
      'gericht',
      'dish',
      'piatto',
      'ki',
      'ai',
    ],
  },
  {
    id: 'random',
    kind: 'action',
    icon: 'dice-5-outline',
    target: { type: 'random' },
    keywords: [
      'zufall',
      'zufallig',
      'random',
      'casuale',
      'caso',
      'uberrasch',
      'surprise',
      'sorpresa',
      'wurfel',
      'dice',
      'dado',
      'was koche',
      'what to cook',
    ],
  },
  {
    id: 'nutritionFilter',
    kind: 'action',
    icon: 'scale-balance',
    target: { type: 'nutritionFilter' },
    keywords: [
      'nahrwerte',
      'nutrition',
      'valori nutrizionali',
      'kalorien',
      'calories',
      'calorie',
      'kcal',
      'protein',
      'eiweiss',
      'proteine',
      'carbs',
      'kohlenhydrate',
      'carboidrati',
      'fett',
      'fat',
      'grassi',
      'filter',
    ],
  },
];

export type AppResult = {
  id: string;
  kind: 'setting' | 'action' | 'ingredient' | 'place' | 'theme';
  label: string;
  icon: string;
  target: AppTarget;
  score: number;
};

const ENTRY_LIMIT = 5;

/** Settings and actions for what was typed, best first. `labelOf` gives the UI-language name. */
export function searchApp(query: string, labelOf: (id: string) => string): AppResult[] {
  const words = wordsOf(query);
  if (words.length === 0 || query.trim().length < 2) return [];
  return APP_ENTRIES.map((entry): AppResult => {
    const label = labelOf(entry.id);
    const score = scoreFields(words, [
      { weight: 10, words: wordsOf(label) },
      { weight: 6, words: wordsOf(entry.keywords.join(' ')) },
    ]);
    return { id: entry.id, kind: entry.kind, label, icon: entry.icon, target: entry.target, score };
  })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, ENTRY_LIMIT);
}

export type LibraryItem = {
  id: string;
  kind: 'ingredient' | 'place' | 'theme';
  /** Name in the UI language. */
  label: string;
  /** Every name it may be typed as, in all languages. */
  names: readonly string[];
};

const LIBRARY_LIMITS = { ingredient: 4, place: 3, theme: 3 } as const;
const LIBRARY_ICONS = {
  ingredient: 'food-apple-outline',
  place: 'map-marker-outline',
  theme: 'calendar-star',
} as const;

/** Ingredients, places and themes for what was typed: a few of each kind, best first. */
export function searchLibrary(query: string, items: readonly LibraryItem[]): AppResult[] {
  const words = wordsOf(query);
  if (words.length === 0 || query.trim().length < 2) return [];
  const scored = items
    .map((item) => ({
      item,
      score: scoreFields(words, [{ weight: 10, words: wordsOf(item.names.join(' ')) }]),
    }))
    .filter((entry) => entry.score > 0)
    // Shorter names first when scores tie: "Egg" before "Egg noodles".
    .sort((a, b) => b.score - a.score || a.item.label.length - b.item.label.length);
  const taken = { ingredient: 0, place: 0, theme: 0 };
  const results: AppResult[] = [];
  for (const { item, score } of scored) {
    if (taken[item.kind] >= LIBRARY_LIMITS[item.kind]) continue;
    taken[item.kind]++;
    const target: AppTarget =
      item.kind === 'ingredient'
        ? { type: 'ingredient', name: item.label }
        : item.kind === 'place'
          ? { type: 'place', id: item.id }
          : { type: 'theme', id: item.id };
    results.push({
      id: `${item.kind}:${item.id}`,
      kind: item.kind,
      label: item.label,
      icon: LIBRARY_ICONS[item.kind],
      target,
      score,
    });
  }
  return results;
}
