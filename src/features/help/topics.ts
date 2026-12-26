import type { ChapterId } from '@/features/guide/chapters';

type Topic = {
  /** One icon per line of text (`topics.<key>.a` to `c` in help.json). */
  icons: readonly [string, string, string];
  /** The guide can show it in the app. */
  chapter?: ChapterId;
};

/** What the "?" of a screen explains: three lines at most, in everyday words. */
export const HELP_TOPICS = {
  recipes: { icons: ['plus', 'magnify', 'gesture-tap-hold'], chapter: 'recipe' },
  newRecipe: { icons: ['pencil-outline', 'creation-outline', 'link-variant'], chapter: 'recipe' },
  batch: { icons: ['image-multiple-outline', 'creation-outline', 'check'] },
  form: { icons: ['format-list-bulleted', 'format-list-numbered', 'check'], chapter: 'recipe' },
  recipe: { icons: ['account-group-outline', 'chef-hat', 'dots-vertical'], chapter: 'cook' },
  cooking: { icons: ['arrow-right', 'timer-outline', 'format-list-bulleted'] },
  nutrition: { icons: ['calculator-variant-outline', 'link-variant', 'alert-circle-outline'] },
  recognize: { icons: ['camera-outline', 'format-list-checks', 'pencil-outline'] },
  translate: { icons: ['translate', 'pencil-outline', 'swap-horizontal'] },
  diet: { icons: ['leaf', 'source-branch', 'alert-circle-outline'] },
  optimize: { icons: ['auto-fix', 'check', 'source-branch'] },
  illustrate: { icons: ['image-outline', 'refresh', 'check'] },
  family: { icons: ['family-tree', 'book-open-variant', 'pencil-outline'] },
  check: { icons: ['check-circle-outline', 'cart-plus', 'pot-steam-outline'] },
  discover: { icons: ['silverware-fork-knife', 'bookmark-outline', 'tune-variant'] },
  arrange: { icons: ['swap-vertical', 'eye-off-outline', 'pin-outline'] },
  collection: { icons: ['bookmark-outline', 'food-apple-outline', 'book-open-variant'] },
  collections: { icons: ['pin-outline', 'eye-off-outline', 'plus'] },
  dish: { icons: ['silverware-fork-knife', 'creation-outline', 'lightbulb-on-outline'] },
  profile: { icons: ['cellphone-lock', 'trophy-outline', 'share-variant-outline'] },
  pantry: { icons: ['plus', 'calendar-clock', 'home-outline'], chapter: 'pantry' },
  shopping: { icons: ['plus', 'check', 'fridge-outline'], chapter: 'shopping' },
  scan: { icons: ['barcode-scan', 'pencil-outline', 'flashlight'] },
  dictate: { icons: ['microphone-outline', 'format-list-checks', 'pencil-outline'] },
  shelf: { icons: ['camera-outline', 'format-list-checks', 'calendar-clock'] },
  receipt: { icons: ['receipt-text-outline', 'format-list-checks', 'tag-outline'] },
  prices: { icons: ['tag-outline', 'storefront-outline', 'chart-line'] },
  foods: { icons: ['food-variant', 'translate', 'shape-outline'] },
  homes: { icons: ['home-outline', 'fridge-outline', 'swap-horizontal'] },
  trash: { icons: ['delete-outline', 'restore', 'calendar-clock'] },
  online: { icons: ['account-outline', 'email-outline', 'creation-outline'] },
  data: { icons: ['cloud-upload-outline', 'content-save-outline', 'restore'], chapter: 'backup' },
} as const satisfies Record<string, Topic>;

export type HelpTopic = keyof typeof HELP_TOPICS;
