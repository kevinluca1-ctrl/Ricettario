// One egg, two eggs: the name of an ingredient follows its amount. A recipe keeps what was
// written; only what is shown changes, so scaling "2 uova" to one person reads "1 uovo".
// Only words of these lists change. Anything else stays as written rather than guessed.
import type { Language } from '@/i18n/languages';

/** m, f, n; "mf" is masculine for one and feminine for many (l'uovo, le uova). */
type Gender = 'm' | 'f' | 'n' | 'mf';
type Noun = { gender: Gender; one: string; many: string };

const list = (gender: Gender, words: string): Noun[] =>
  words.split(' ').map((pair) => {
    const [one = '', many = ''] = pair.split('/');
    return { gender, one: one.replace(/_/g, ' '), many: many.replace(/_/g, ' ') };
  });

const NOUNS: Readonly<Record<Language, readonly Noun[]>> = {
  de: [
    ...list(
      'n',
      // The same word for one and many; listed so the Italian "zucchini" is not applied.
      'eigelb/eigelb eiweiß/eiweiß brötchen/brötchen würstchen/würstchen ' +
        'radieschen/radieschen hähnchen/hähnchen ei/eier blatt/blätter kotelett/koteletts steak/steaks filet/filets baguette/baguettes ' +
        'brot/brote löffelbiskuit/löffelbiskuits',
    ),
    ...list(
      'm',
      'apfel/äpfel kürbis/kürbisse champignon/champignons pilz/pilze pfifferling/pfifferlinge ' +
        'pfirsich/pfirsiche zweig/zweige wrap/wraps kopf/köpfe fisch/fische ' +
        'cornichon/cornichons',
    ),
    ...list(
      'f',
      'zucchini/zucchini peperoni/peperoni paprika/paprika ananas/ananas ' +
        'zwiebel/zwiebeln schalotte/schalotten stange/stangen karotte/karotten möhre/möhren ' +
        'rübe/rüben kartoffel/kartoffeln tomate/tomaten aubergine/auberginen schote/schoten ' +
        'gurke/gurken artischocke/artischocken olive/oliven kaper/kapern zitrone/zitronen ' +
        'limette/limetten limone/limonen orange/orangen mandarine/mandarinen ' +
        'clementine/clementinen grapefruit/grapefruits birne/birnen banane/bananen ' +
        'nektarine/nektarinen aprikose/aprikosen pflaume/pflaumen zwetschge/zwetschgen ' +
        'feige/feigen dattel/datteln kirsche/kirschen beere/beeren mango/mangos ' +
        'avocado/avocados kiwi/kiwis melone/melonen quitte/quitten traube/trauben nelke/nelken ' +
        'semmel/semmeln nuss/nüsse mandel/mandeln kastanie/kastanien marone/maronen ' +
        'wurst/würste keule/keulen brust/brüste haxe/haxen sardelle/sardellen garnele/garnelen ' +
        'muschel/muscheln forelle/forellen dorade/doraden ente/enten zehe/zehen knolle/knollen ' +
        'scheibe/scheiben dose/dosen packung/packungen tortilla/tortillas platte/platten ' +
        'kugel/kugeln pastinake/pastinaken chili/chilis erbse/erbsen bohne/bohnen',
    ),
  ],
  en: list(
    'n',
    'zucchini/zucchini porcini/porcini egg/eggs yolk/yolks egg_white/egg_whites onion/onions shallot/shallots scallion/scallions ' +
      'leek/leeks carrot/carrots potato/potatoes tomato/tomatoes courgette/courgettes ' +
      'eggplant/eggplants aubergine/aubergines bell_pepper/bell_peppers red_pepper/red_peppers ' +
      'green_pepper/green_peppers yellow_pepper/yellow_peppers chili_pepper/chili_peppers ' +
      'chilli/chillies chili/chilis jalapeño/jalapeños cucumber/cucumbers gherkin/gherkins ' +
      'pumpkin/pumpkins artichoke/artichokes radish/radishes parsnip/parsnips turnip/turnips ' +
      'beet/beets mushroom/mushrooms olive/olives caper/capers lemon/lemons lime/limes ' +
      'orange/oranges mandarin/mandarins clementine/clementines grapefruit/grapefruits ' +
      'apple/apples pear/pears banana/bananas peach/peaches nectarine/nectarines ' +
      'apricot/apricots plum/plums fig/figs date/dates cherry/cherries berry/berries ' +
      'strawberry/strawberries raspberry/raspberries blueberry/blueberries ' +
      'blackberry/blackberries grape/grapes mango/mangoes avocado/avocados kiwi/kiwis ' +
      'melon/melons pineapple/pineapples pomegranate/pomegranates quince/quinces clove/cloves ' +
      'leaf/leaves pod/pods stick/sticks stalk/stalks rib/ribs sprig/sprigs bulb/bulbs ' +
      'head/heads roll/rolls bun/buns bagel/bagels tortilla/tortillas wrap/wraps ' +
      'baguette/baguettes loaf/loaves walnut/walnuts almond/almonds hazelnut/hazelnuts ' +
      'pecan/pecans chestnut/chestnuts sausage/sausages frankfurter/frankfurters ' +
      'burger/burgers steak/steaks chop/chops cutlet/cutlets fillet/fillets filet/filets ' +
      'breast/breasts thigh/thighs drumstick/drumsticks wing/wings leg/legs shank/shanks ' +
      'anchovy/anchovies prawn/prawns mussel/mussels clam/clams scallop/scallops sheet/sheets ' +
      'slice/slices can/cans tin/tins packet/packets ladyfinger/ladyfingers cob/cobs ' +
      'meatball/meatballs dumpling/dumplings',
  ),
  it: [
    ...list('mf', 'uovo/uova'),
    ...list(
      'm',
      'avocado/avocado kiwi/kiwi lime/lime ananas/ananas champignon/champignon mango/manghi ' +
        'tuorlo/tuorli albume/albumi cipollotto/cipollotti scalogno/scalogni porro/porri ' +
        'pomodoro/pomodori pomodorino/pomodorini zucchino/zucchini peperone/peperoni ' +
        'peperoncino/peperoncini cetriolo/cetrioli finocchio/finocchi carciofo/carciofi ' +
        'ravanello/ravanelli asparago/asparagi fungo/funghi porcino/porcini cappero/capperi ' +
        'limone/limoni mandarino/mandarini pompelmo/pompelmi fico/fichi dattero/datteri ' +
        'lampone/lamponi mirtillo/mirtilli melone/meloni chiodo/chiodi baccello/baccelli ' +
        'spicchio/spicchi rametto/rametti gambo/gambi mazzetto/mazzetti panino/panini ' +
        'filetto/filetti petto/petti gambero/gamberi gamberetto/gamberetti ' +
        'calamaro/calamari savoiardo/savoiardi biscotto/biscotti foglio/fogli ' +
        'cubetto/cubetti pezzo/pezzi barattolo/barattoli',
    ),
    ...list(
      'f',
      'cipolla/cipolle carota/carote patata/patate zucchina/zucchine melanzana/melanzane ' +
        'zucca/zucche rapa/rape barbabietola/barbabietole oliva/olive arancia/arance ' +
        'clementina/clementine mela/mele pera/pere banana/banane pesca/pesche ' +
        'albicocca/albicocche prugna/prugne susina/susine ciliegia/ciliegie fragola/fragole ' +
        'mora/more melagrana/melagrane noce/noci mandorla/mandorle nocciola/nocciole ' +
        'castagna/castagne bacca/bacche stecca/stecche foglia/foglie costa/coste fetta/fette ' +
        'piadina/piadine tortilla/tortillas salsiccia/salsicce bistecca/bistecche ' +
        'braciola/braciole cotoletta/cotolette coscia/cosce acciuga/acciughe alice/alici ' +
        'sardina/sardine cozza/cozze vongola/vongole seppia/seppie pagnotta/pagnotte ' +
        'bustina/bustine polpetta/polpette',
    ),
  ],
};

type Found = { noun: Noun; many: boolean };
const index = (nouns: readonly Noun[]) =>
  new Map(
    nouns.flatMap((noun): [string, Found][] => [
      [noun.one, { noun, many: false }],
      [noun.many, { noun, many: true }],
    ]),
  );
const FORMS: Readonly<Record<Language, ReadonlyMap<string, Found>>> = {
  de: index(NOUNS.de),
  en: index(NOUNS.en),
  it: index(NOUNS.it),
};

/** "1 Handvoll Himbeeren": the amount counts the hand, not the berries. */
const MEASURES = new Set(
  (
    'handvoll becher tasse tassen glas gläser netz beutel päckchen packung packungen dose dosen ' +
    'bund schale schalen schälchen portion portionen kiste korb tüte tüten paar dutzend ' +
    'handful handfuls cup cups glass bag bags bowl jar jars punnet pack packet bunch box basket ' +
    'tub carton dozen pair of ' +
    'manciata manciate tazza tazze bicchiere vaschetta vasetto sacchetto confezione cestino'
  ).split(' '),
);

const lower = (text: string) => text.toLocaleLowerCase();
/** `text` with a capital first letter where `like` has one. */
const cased = (text: string, like: string) =>
  /^\p{Lu}/u.test(like) ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text;

// ---------- German ----------

/** The end of a compound: "Gemüsezwiebeln". At least four letters, so "Brei" is no "Ei". */
function germanNoun(word: string): { found: Found; head: string } | null {
  const text = lower(word);
  const whole = FORMS.de.get(text);
  if (whole) return { found: whole, head: '' };
  let best: { found: Found; head: string } | null = null;
  for (const [form, found] of FORMS.de) {
    if (form.length < 4 || !text.endsWith(form)) continue;
    const head = word.slice(0, -form.length);
    if (!best || head.length < best.head.length) best = { found, head };
  }
  return best;
}

/** "großes Ei" and "große Eier", "reifer Apfel" and "reife Äpfel"; feminine stays "rote". */
function germanAdjective(word: string, gender: Gender, many: boolean): string {
  const one = gender === 'm' ? 'er' : gender === 'n' ? 'es' : 'e';
  const [from, to] = many ? [one, 'e'] : ['e', one];
  return word.length > from.length + 2 && word.endsWith(from)
    ? word.slice(0, -from.length) + to
    : word;
}

function german(name: string, many: boolean): string | null {
  const parts = name.split(/([\s-]+)/);
  const last = parts.length - 1;
  const hit = germanNoun(parts[last] ?? '');
  if (!hit) return null;
  const { found, head } = hit;
  if (found.many === many) return name;
  const { noun } = found;
  const form = many ? noun.many : noun.one;
  const words = parts.map((part, position) => {
    if (position === last) return head ? head + form : cased(form, part);
    // Words in front of the noun, not the first half of "Bio-Ei".
    const isWord = position % 2 === 0 && !/-/.test(parts[position + 1] ?? '');
    return isWord ? germanAdjective(part, noun.gender, many) : part;
  });
  return words.join('');
}

// ---------- English ----------

function english(name: string, many: boolean): string | null {
  const words = name.split(' ');
  for (const size of [2, 1]) {
    if (words.length < size) continue;
    const tail = words.slice(-size).join(' ');
    const found = FORMS.en.get(lower(tail));
    if (!found) continue;
    if (found.many === many) return name;
    const form = cased(many ? found.noun.many : found.noun.one, tail);
    return [...words.slice(0, -size), form].join(' ');
  }
  return null;
}

// ---------- Italian ----------

/** One masculine, one feminine, many masculine, many feminine. */
type Agreement = readonly [string, string, string, string];
const ADJECTIVES: ReadonlyMap<string, Agreement> = new Map(
  [
    ...(
      'ross grass piccol gross inter matur giall ner novell sod crud cott fredd cald tiepid ' +
      'pien tener dur san lung cort sciolt pest'
    )
      .split(' ')
      .map((stem): Agreement => [`${stem}o`, `${stem}a`, `${stem}i`, `${stem}e`]),
    ...'fresc secc bianc'
      .split(' ')
      .map((stem): Agreement => [`${stem}o`, `${stem}a`, `${stem}hi`, `${stem}he`]),
    ['medio', 'media', 'medi', 'medie'] as const,
    ...'grand verd dolc'
      .split(' ')
      .map((stem): Agreement => [`${stem}e`, `${stem}e`, `${stem}i`, `${stem}i`]),
  ].flatMap((forms) => forms.map((form): [string, Agreement] => [form, forms])),
);
/** Participles: "tritate", "bolliti", "sbattuta". */
const PARTICIPLE = /^(\p{L}{2,}(?:at|it|ut))[oaie]$/u;

const place = (gender: Gender, many: boolean) =>
  (many ? 2 : 0) + (gender === 'f' || (gender === 'mf' && many) ? 1 : 0);

/** The word in the other number, when it stands in the number the noun had. */
function agree(word: string, gender: Gender, many: boolean): string {
  const text = lower(word);
  const stem = PARTICIPLE.exec(text)?.[1];
  const forms: Agreement | undefined =
    ADJECTIVES.get(text) ?? (stem ? [`${stem}o`, `${stem}a`, `${stem}i`, `${stem}e`] : undefined);
  if (!forms || forms[place(gender, !many)] !== text) return word;
  return cased(forms[place(gender, many)] ?? text, word);
}

/** Behind one of these words nothing belongs to the noun any more: "in padella calda". */
const ITALIAN_LINK =
  /^(?:di|a|da|in|con|su|per|tra|e|o|senza|(?:d|dell|all|nell|sull|dall)['’].*|(?:de|a|ne|su|da)(?:l|llo|lla|i|gli|lle))$/;

function agreeUntilLink(words: readonly string[], gender: Gender, many: boolean): string[] {
  const end = words.findIndex((word) => ITALIAN_LINK.test(lower(word)));
  return words.map((word, position) =>
    end >= 0 && position >= end ? word : agree(word, gender, many),
  );
}

/** The noun comes first, or behind one adjective: "grosse patate". */
function italianNoun(words: readonly string[]): { found: Found; at: number } | null {
  for (const at of [0, 1]) {
    const found = FORMS.it.get(lower(words[at] ?? ''));
    if (found) return { found, at };
  }
  return null;
}

function italian(name: string, many: boolean): string | null {
  const words = name.split(' ');
  const hit = italianNoun(words);
  if (!hit) return null;
  const { found, at } = hit;
  if (found.many === many) return name;
  const { noun } = found;
  const agreed = agreeUntilLink(words, noun.gender, many);
  agreed[at] = cased(many ? noun.many : noun.one, words[at] ?? '');
  return agreed.join(' ');
}

// ---------- What the app uses ----------

const RULES: Readonly<Record<Language, (name: string, many: boolean) => string | null>> = {
  de: german,
  en: english,
  it: italian,
};
const LANGUAGES: readonly Language[] = ['de', 'en', 'it'];

/** The recipe's own language first; a word of another language still counts right. */
const order = (language: Language) => [language, ...LANGUAGES.filter((item) => item !== language)];

/** "2 uova", but "200 g" and "1 Dose Tomaten": only what is counted in pieces. */
const isCounted = (quantity: number | null, unit: string | null): quantity is number =>
  quantity !== null && (unit === null || unit === 'pc');

const hasMeasure = (name: string) => name.split(' ').some((word) => MEASURES.has(lower(word)));

/** Half an onion is an onion. */
export const isMany = (quantity: number) => quantity > 1;

/** The name of an ingredient in the number that fits its amount. */
export function countedName(
  name: string,
  quantity: number | null,
  unit: string | null,
  language: Language,
): string {
  if (!isCounted(quantity, unit) || hasMeasure(name)) return name;
  for (const item of order(language)) {
    const text = RULES[item](name, isMany(quantity));
    if (text !== null) return text;
  }
  return name;
}

/** The words behind the comma; only Italian ones change with the number. */
export function countedPreparation(
  preparation: string,
  name: string,
  quantity: number | null,
  unit: string | null,
  language: Language,
): string {
  if (!isCounted(quantity, unit) || hasMeasure(name)) return preparation;
  const known = order(language).find((item) => RULES[item](name, true) !== null);
  const hit = known === 'it' ? italianNoun(name.split(' ')) : null;
  const many = isMany(quantity);
  if (!hit || hit.found.many === many) return preparation;
  return preparation
    .split(', ')
    .map((part) => agreeUntilLink(part.split(' '), hit.found.noun.gender, many).join(' '))
    .join(', ');
}
