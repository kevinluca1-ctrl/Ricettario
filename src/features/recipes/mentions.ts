// Finds the ingredients of a recipe where its steps mention them (ADR-0024). No AI and no
// dictionary of the whole language: only the few foods this recipe lists are looked for, as whole
// words, the longest name first. When a word could mean two of them it stays plain text: no pill
// is better than a wrong one. Pure.
import { wordForms } from '@/features/import/mapDraft';
import { normalizeName } from '@/features/suggestions/match';

export type MentionFood = {
  id: string;
  category: string | null;
  /** Its names in the language of the steps, and as the recipe writes it. */
  names: readonly string[];
};
export type StepPart = { text: string; food: MentionFood | null };

/** Short names people use in a step for a longer one in the list: "the oil" for "olive oil". */
const SHORT = new Set(
  (
    'ol mehl kase zwiebel sahne essig zucker bruhe nudel reis fleisch fisch wein milch pfeffer ' +
    'salz tomate bohne nuss butter brot pilz schokolade kohl kartoffel linse knoblauch ei wasser ' +
    'hahnchen speck wurst hefe zitrone karotte mohre paprika joghurt honig senf schinken garnele ' +
    'oil flour cheese onion cream vinegar sugar stock broth noodle rice meat fish wine milk ' +
    'pepper salt tomato bean nut bread mushroom chocolate cabbage potato lentil garlic egg water ' +
    'chicken beef pork bacon sausage yeast lemon carrot yogurt honey mustard ham shrimp prawn ' +
    'olio farina formaggio cipolla panna aceto zucchero brodo riso carne pesce vino latte pepe ' +
    'sale pomodoro fagiolo noce pane fungo cioccolato cavolo patata lenticchia pollo manzo maiale ' +
    'aglio uovo burro acqua pancetta salsiccia pasta lievito limone carota miele senape ' +
    'prosciutto gambero'
  ).split(' '),
);
/** The kind of food is a name too, when the recipe has only one of the kind. */
const KIND: Readonly<Partial<Record<string, readonly string[]>>> = {
  pasta: ['pasta', 'nudel', 'noodle'],
  meat: ['fleisch', 'meat', 'carne'],
  fish: ['fisch', 'fish', 'pesce'],
};
/** Pieces of a food, written in one word with it in German: "Knoblauchzehen". */
const PIECES =
  /^(n|s)?(zehe|wurfel|scheibe|ring|streifen|blatt|blatter|blattchen|stuck|stucke|saft|schale|abrieb|zeste|hack)(n|en|e|er)?$/;
/** What follows makes it another food: "tomato sauce" is not the tomatoes. */
const OTHER_FOOD = new Set(
  'sauce sosse paste mark powder pulver soup suppe stock broth bruhe oil ol milk milch flour mehl butter'.split(
    ' ',
  ),
);

const isWord = (text: string) => /[\p{L}\p{N}]/u.test(text);

/** The word and its likely singulars; for very short stems only the sure ones ("ein" is no "Ei"). */
function formsOf(word: string): string[] {
  return wordForms(word).filter((form) => {
    const ending = word.slice(form.length);
    if (form === word || form.length >= 4) return true;
    return form.length === 3 ? ['s', 'er', 'e'].includes(ending) : ending === 'er';
  });
}

const sameWord = (a: string, b: string) => {
  if (a === b) return true;
  const forms = formsOf(a);
  return formsOf(b).some((form) => forms.includes(form));
};

type Phrase = { food: MentionFood; words: string[] };
export type Mentions = { phrases: Phrase[]; short: Map<string, MentionFood | null> };

/** What to look for, prepared once per recipe. */
export function prepareMentions(foods: readonly MentionFood[]): Mentions {
  const phrases: Phrase[] = [];
  const short = new Map<string, MentionFood | null>();
  const offer = (word: string, food: MentionFood) => {
    const known = short.get(word);
    short.set(word, known === undefined || known?.id === food.id ? food : null);
  };
  for (const food of foods) {
    for (const name of food.names) {
      const words = normalizeName(name.replace(/\(.*?\)/g, ' '))
        .split(' ')
        .filter(Boolean);
      // One letter or a bare number would be found everywhere.
      if (words.join('').length < 2 || words.every((word) => /^\d+$/.test(word))) continue;
      phrases.push({ food, words });
      for (const word of words) {
        for (const head of SHORT) {
          const compound = word.length > head.length + 2 && word.endsWith(head) && head.length > 2;
          const oil = head === 'ol' && word.length > 4 && word.endsWith('ol');
          if (compound || oil || sameWord(word, head)) offer(head, food);
        }
      }
    }
    for (const word of KIND[food.category ?? ''] ?? []) offer(word, food);
  }
  phrases.sort((a, b) => b.words.length - a.words.length);
  return { phrases, short };
}

/** The step cut into plain text and mentioned foods; joined again it is the same text. */
export function findMentions(text: string, { phrases, short }: Mentions): StepPart[] {
  const tokens = text.match(/[\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+/gu) ?? [];
  // Places of the words among the tokens; what is between them is spaces and punctuation.
  const places = tokens.flatMap((token, index) => (isWord(token) ? [index] : []));
  const folded = places.map((place) => normalizeName(tokens[place]!));
  // A name does not reach over the end of a sentence or a comma.
  const joined = (at: number) => /^[\s'’-]+$/.test(tokens[places[at]! + 1] ?? '');

  const matchAt = (at: number): { food: MentionFood; length: number } | null => {
    const fits = phrases.filter(({ words }) =>
      words.every(
        (word, offset) =>
          folded[at + offset] !== undefined &&
          sameWord(folded[at + offset]!, word) &&
          (offset === words.length - 1 || joined(at + offset)),
      ),
    );
    const longest = fits[0];
    if (longest) {
      const best = fits.filter((fit) => fit.words.length === longest.words.length);
      // Exactly this word beats a guessed plural.
      const exact = best.filter((fit) =>
        fit.words.every((word, offset) => folded[at + offset] === word),
      );
      const ids = new Set((exact.length > 0 ? exact : best).map((fit) => fit.food.id));
      const { food } = exact[0] ?? longest;
      return ids.size === 1 ? { food, length: longest.words.length } : null;
    }
    const word = folded[at]!;
    const pieces = phrases.filter(
      ({ words }) =>
        words.length === 1 &&
        words[0]!.length >= 4 &&
        word.startsWith(words[0]!) &&
        PIECES.test(word.slice(words[0]!.length)),
    );
    if (new Set(pieces.map((fit) => fit.food.id)).size === 1) {
      return { food: pieces[0]!.food, length: 1 };
    }
    for (const form of formsOf(word)) {
      const food = short.get(form);
      if (food) return { food, length: 1 };
    }
    return null;
  };

  const parts: StepPart[] = [];
  const push = (piece: string, food: MentionFood | null) => {
    if (piece === '') return;
    const last = parts.at(-1);
    if (!food && last && !last.food) last.text += piece;
    else parts.push({ text: piece, food });
  };
  let token = 0;
  for (let at = 0; at < places.length;) {
    const match = matchAt(at);
    const next = match ? at + match.length : at + 1;
    const other = match && joined(next - 1) && OTHER_FOOD.has(folded[next] ?? '');
    if (match && !other) {
      const start = places[at]!;
      const end = places[next - 1]! + 1;
      push(tokens.slice(token, start).join(''), null);
      push(tokens.slice(start, end).join(''), match.food);
      token = end;
      at = next;
    } else {
      // The other food as a whole stays plain, its last word too.
      at = other ? next + 1 : at + 1;
    }
  }
  push(tokens.slice(token).join(''), null);
  return parts;
}

/** Pieces for a line that wraps by itself: every word with its space, a pill with its comma. */
export type FlowPiece =
  | { kind: 'word'; text: string }
  | { kind: 'food'; before: string; text: string; after: string; space: boolean; food: MentionFood }
  | { kind: 'break' };

export function flowPieces(parts: readonly StepPart[]): FlowPiece[] {
  const pieces: FlowPiece[] = [];
  parts.forEach((part) => {
    if (part.food) {
      // An opening bracket or quote right before the food stays with it.
      const last = pieces.at(-1);
      const before = last?.kind === 'word' && !/\s$/.test(last.text) ? last.text : '';
      if (before) pieces.pop();
      pieces.push({
        kind: 'food',
        before,
        text: part.text,
        after: '',
        space: false,
        food: part.food,
      });
      return;
    }
    let rest = part.text;
    const pill = pieces.at(-1);
    if (pill?.kind === 'food') {
      const glued = /^[^\s]+/.exec(rest)?.[0] ?? '';
      pill.after = glued;
      rest = rest.slice(glued.length);
      pill.space = /^[^\S\n]/.test(rest);
      rest = rest.replace(/^[^\S\n]+/, '');
    }
    rest.split('\n').forEach((line, index) => {
      if (index > 0) pieces.push({ kind: 'break' });
      for (const word of line.match(/\S+\s*/g) ?? []) pieces.push({ kind: 'word', text: word });
    });
  });
  return pieces;
}
