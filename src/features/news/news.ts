// What is new in each version, for the people who use the app. The texts are in `news.json`; the
// pictured screen and the page in the settings say the same (docs/adr/0044).

type NewsItem = {
  /** Its texts are `items.<key>`, its picture is in `pictures.tsx`. */
  key: string;
  icon: string;
  /** Only accounts of family and friends have it. */
  invited?: true;
};

/** Newest version first. A new version gets a new entry; a test compares it with package.json. */
export const NEWS = [
  {
    version: '1.0.1',
    items: [
      { key: 'batch', icon: 'layers-triple-outline' },
      { key: 'green', icon: 'auto-fix' },
      { key: 'draft', icon: 'content-save-check-outline' },
      { key: 'tags', icon: 'tag-multiple-outline' },
      { key: 'serving', icon: 'cookie-outline' },
      { key: 'list', icon: 'view-list-outline' },
      { key: 'world', icon: 'earth' },
      { key: 'feedback', icon: 'message-text-outline', invited: true },
    ],
  },
] as const satisfies readonly { version: string; items: readonly NewsItem[] }[];

export const LATEST_NEWS = NEWS[0];
type Items = (typeof NEWS)[number]['items'];
export type NewsKey = Items[number]['key'];

/** The news this account can use. */
export const newsFor = (items: Items, invited: boolean) =>
  items.filter((item) => invited || !('invited' in item));
