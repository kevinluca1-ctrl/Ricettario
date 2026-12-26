// What became of tags and themes of older versions (docs/adr/0040). Seventy-five tags and forty
// themes said some things twice; today there is one library. Old ids still come in from backups,
// the recycle bin and unfinished work, and the old names are still typed and written by sources.
// Pure: also used where drafts are read.

type Names = { de: string; en: string; it: string };
type Merged = { id: string; into: string; names: Names };

export const MERGED_TAGS: readonly Merged[] = [
  merged('quick', 'under_30_min', 'Schnell', 'Quick', 'Veloce'),
  merged('batch_cooking', 'make_ahead', 'Vorkochen', 'Batch cooking', 'Cucina in grandi quantità'),
  merged('raw', 'no_cook', 'Roh', 'Raw', 'Crudo'),
  merged('kids', 'family', 'Kinderfreundlich', 'Kid friendly', 'Adatto ai bambini'),
  merged('elegant', 'festive', 'Raffiniert', 'Elegant', 'Raffinato'),
  merged('roasted', 'baked', 'Ofengebraten', 'Roasted', 'Arrosto'),
  merged('bbq', 'grilled', 'Barbecue', 'Barbecue', 'Barbecue'),
  merged('slow_cooked', 'braised', 'Langsam gegart', 'Slow cooked', 'Cottura lenta'),
  merged('classic', 'traditional', 'Klassiker', 'Classic', 'Classico'),
  merged('fresh', 'light', 'Frisch', 'Fresh', 'Fresco'),
  merged('rustic', 'hearty', 'Rustikal', 'Rustic', 'Rustico'),
];

function merged(slug: string, into: string, de: string, en: string, it: string): Merged {
  return { id: `tag.${slug}`, into: `tag.${into}`, names: { de, en, it } };
}

/** Two themes said the same as another one; every other theme kept its slug. */
const MERGED_THEMES: Readonly<Record<string, string>> = {
  lenten_fasting: 'tag.lent',
  harvest: 'tag.harvest_festival',
};

/** Names that are not a tag's own any more, but still mean it. */
const RENAMED: Readonly<Record<string, readonly string[]>> = {
  'tag.family': ['Familienessen', 'Family meal', 'Pranzo in famiglia'],
  'tag.festive': ['Festivo'],
  'tag.no_cook': ['No cook'],
  'tag.lunchbox': ['Lunchbox', 'Schiscetta'],
  'tag.project': ['Weekend project'],
  'tag.baked': ['Baked'],
  'tag.grilled': ['Gegrillt', 'Grilled', 'Alla griglia'],
  'tag.braised': ['Geschmort', 'Braised', 'Brasato'],
  'tag.light': ['Leicht', 'Light', 'Leggero'],
  'tag.lent': ['Fastenküche', 'Lenten fasting', 'Cucina di magro'],
  'tag.harvest_festival': ['Erntezeit', 'Harvest time', 'Vendemmia e raccolto'],
};

const INTO = new Map(MERGED_TAGS.map((old) => [old.id, old.into]));

/** The tag that stands for this one today; every other id comes back as it is. */
export const currentTag = (id: string): string => INTO.get(id) ?? id;

export const isMergedTag = (id: string): boolean => INTO.has(id);

export const tagOfTheme = (themeId: string): string => MERGED_THEMES[themeId] ?? `tag.${themeId}`;

/** Tags and themes of an older version as tags of today, each once, tags first. */
export const currentTags = (
  tags: readonly string[],
  themeIds: readonly string[] = [],
): string[] => [...new Set([...tags.map(currentTag), ...themeIds.map(tagOfTheme)])];

const OTHER_NAMES = new Map<string, readonly string[]>();
for (const [id, names] of Object.entries(RENAMED)) OTHER_NAMES.set(id, names);
for (const old of MERGED_TAGS) {
  OTHER_NAMES.set(old.into, [...(OTHER_NAMES.get(old.into) ?? []), ...Object.values(old.names)]);
}

/** Every further name a tag is found by, in any language. */
export const otherTagNames = (id: string): readonly string[] => OTHER_NAMES.get(id) ?? [];
