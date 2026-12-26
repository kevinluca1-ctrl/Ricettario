// The tag library by its groups, for the picker and the filter (docs/adr/0040). Pure.
import { TAG_GROUPS, type TagGroup } from '@/db/schema/types';

/** Tags somebody made have a group of their own at the end. */
export type TagGroupKey = TagGroup | 'custom';

export const TAG_GROUP_ICONS: Readonly<Record<TagGroupKey, string>> = {
  effort: 'timer-outline',
  occasion: 'account-group-outline',
  feast: 'calendar-star',
  season: 'weather-partly-cloudy',
  technique: 'chef-hat',
  character: 'star-outline',
  main_ingredient: 'food-apple-outline',
  history: 'castle',
  custom: 'tag-outline',
};

type Tag = { isSeeded: boolean; group: string | null };

export const tagGroupOf = (tag: Tag | undefined): TagGroupKey =>
  (tag?.isSeeded && TAG_GROUPS.find((group) => group === tag.group)) || 'custom';

/** Every group that has tags, in library order. */
export function groupTags<T extends Tag>(tags: readonly T[]): { key: TagGroupKey; tags: T[] }[] {
  return [...TAG_GROUPS, 'custom' as const]
    .map((key) => ({ key, tags: tags.filter((tag) => tagGroupOf(tag) === key) }))
    .filter((group) => group.tags.length > 0);
}
