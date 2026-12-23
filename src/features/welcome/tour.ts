import type { Href } from 'expo-router';

import type { WelcomePhoto } from './photos';

type TourStep = {
  key: string;
  icon: string;
  photo: WelcomePhoto;
  /** One icon per line of text (`tour.steps.<key>.points`). */
  points: readonly [string, string, string];
  /** Where "Show me" goes; none for features that live inside a recipe. */
  open?: Href;
};

/** The tour in the order a new user meets the features. Texts: `welcome.json`. */
export const TOUR_STEPS = [
  {
    key: 'create',
    icon: 'book-plus-outline',
    photo: 'pancakes',
    points: ['pencil-outline', 'creation-outline', 'image-outline'],
    open: '/recipe/import',
  },
  {
    key: 'import',
    icon: 'tray-arrow-down',
    photo: 'cake',
    points: ['link-variant', 'text-box-search-outline', 'share-variant-outline'],
    open: '/recipe/import',
  },
  {
    key: 'find',
    icon: 'magnify',
    photo: 'salad',
    points: ['text-search', 'filter-variant', 'dice-multiple-outline'],
    open: '/',
  },
  {
    key: 'cook',
    icon: 'pot-steam-outline',
    photo: 'tagliatelle',
    points: ['account-group-outline', 'format-list-numbered', 'timer-outline'],
  },
  {
    key: 'nutrition',
    icon: 'leaf',
    photo: 'bowl',
    points: ['chart-donut', 'food-apple-outline', 'alert-circle-outline'],
    open: '/settings/food',
  },
  {
    key: 'ai',
    icon: 'creation-outline',
    photo: 'curry',
    points: ['auto-fix', 'source-branch', 'image-multiple-outline'],
    open: '/settings/online',
  },
  {
    key: 'languages',
    icon: 'translate',
    photo: 'ramen',
    points: ['swap-horizontal', 'food-variant', 'scale'],
    open: '/pantry/foods',
  },
  {
    key: 'pantry',
    icon: 'fridge-outline',
    photo: 'farfalle',
    points: ['barcode-scan', 'camera-outline', 'calendar-clock'],
    open: '/pantry',
  },
  {
    key: 'shopping',
    icon: 'cart-outline',
    photo: 'bread',
    points: ['format-list-checks', 'receipt-text-outline', 'tag-outline'],
    open: '/pantry',
  },
  {
    key: 'discover',
    icon: 'compass-outline',
    photo: 'pizza',
    points: ['silverware-fork-knife', 'weather-sunny', 'map-outline'],
    open: '/discover',
  },
  {
    key: 'share',
    icon: 'share-variant-outline',
    photo: 'penne',
    points: ['message-text-outline', 'file-pdf-box', 'file-word-outline'],
  },
  {
    key: 'safe',
    icon: 'shield-check-outline',
    photo: 'soup',
    points: ['cellphone', 'cloud-upload-outline', 'lock-outline'],
    open: '/settings/data',
  },
] as const satisfies readonly TourStep[];
