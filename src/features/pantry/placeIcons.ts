import type { StorageLocation } from '@/db/schema/types';

export const PLACE_ICONS: Record<StorageLocation, string> = {
  fridge: 'fridge-outline',
  freezer: 'snowflake',
  pantry: 'food-variant',
  spices: 'shaker-outline',
};
