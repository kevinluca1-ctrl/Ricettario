// GENERATED from src/features/optimize/foodSafety.ts by scripts/sync-functions.mjs. Do not edit here.
// Food-safety table and validator for the AI method optimizer (docs/PLAN.md 6.8). The AI
// may reorder steps and suggest temperatures and times, but its answer is only offered when
// this deterministic check passes: no stated core temperature below the minimum for what is
// in the recipe, no "rare" advice for poultry or minced meat, and no less heating than the
// original for steps that handle those foods. Pure; unit tested.

export type SafetyRule = {
  id: 'poultry' | 'minced' | 'pork' | 'whole_meat' | 'fish' | 'egg_dish' | 'leftovers';
  /** Lower-case words (English, German, Italian) that mark the food in a recipe or step. */
  keywords: readonly string[];
  /** Lowest safe core temperature in degrees Celsius. */
  minCoreC: number;
  /** Words that mean the food is served undercooked; never allowed for this rule. */
  forbiddenDoneness: readonly string[];
};

const UNDERCOOKED = [
  'rare',
  'medium rare',
  'medium-rare',
  'underdone',
  'roh',
  'blutig',
  'halb durch',
  'al sangue',
  'poco cotto',
  'al sangue',
];

export const SAFETY_RULES: readonly SafetyRule[] = [
  {
    id: 'poultry',
    keywords: [
      'chicken',
      'turkey',
      'duck',
      'goose',
      'poultry',
      'hähnchen',
      'huhn',
      'hühner',
      'pute',
      'truthahn',
      'ente',
      'gans',
      'geflügel',
      'pollo',
      'tacchino',
      'anatra',
      'oca',
    ],
    minCoreC: 74,
    forbiddenDoneness: UNDERCOOKED,
  },
  {
    id: 'minced',
    keywords: [
      'minced',
      'ground beef',
      'ground pork',
      'mince',
      'hackfleisch',
      'hack',
      'gehackt',
      'carne macinata',
      'macinato',
      'burger',
      'sausage',
      'wurst',
      'salsiccia',
    ],
    minCoreC: 71,
    forbiddenDoneness: UNDERCOOKED,
  },
  {
    id: 'pork',
    keywords: ['pork', 'schwein', 'maiale', 'suino', 'ham hock', 'bacon', 'speck', 'guanciale'],
    minCoreC: 63,
    forbiddenDoneness: ['rare', 'medium rare', 'medium-rare', 'roh', 'blutig', 'al sangue'],
  },
  {
    id: 'whole_meat',
    keywords: [
      'beef',
      'lamb',
      'veal',
      'steak',
      'rind',
      'lamm',
      'kalb',
      'manzo',
      'agnello',
      'vitello',
    ],
    minCoreC: 63,
    forbiddenDoneness: [],
  },
  {
    id: 'fish',
    keywords: [
      'fish',
      'salmon',
      'cod',
      'trout',
      'fisch',
      'lachs',
      'kabeljau',
      'pesce',
      'salmone',
      'merluzzo',
    ],
    minCoreC: 63,
    forbiddenDoneness: [],
  },
  {
    id: 'egg_dish',
    keywords: ['egg', 'eier', 'ei ', 'uova', 'uovo'],
    minCoreC: 72,
    forbiddenDoneness: [],
  },
  {
    id: 'leftovers',
    keywords: ['leftover', 'reheat', 'reste', 'aufwärmen', 'avanzi', 'riscalda'],
    minCoreC: 74,
    forbiddenDoneness: [],
  },
];

export type MethodStep = {
  text: string;
  temperatureC: number | null;
  durationMin: number | null;
};

export type SafetyViolation =
  | {
      kind: 'coreTemperature';
      rule: SafetyRule['id'];
      stepIndex: number;
      stated: number;
      min: number;
    }
  | { kind: 'undercooked'; rule: SafetyRule['id']; stepIndex: number; word: string }
  | { kind: 'lessHeat'; rule: SafetyRule['id']; stepIndex: number };

/**
 * Whether the text names one of the foods. Short words ("oca", "ente", "ei") must start a
 * word, otherwise "avocado" would read as goose; longer words may sit inside a German
 * compound ("Rinderhackfleisch").
 */
function mentions(text: string, keywords: readonly string[]): boolean {
  const lower = ` ${text.toLowerCase()} `;
  return keywords.some((word) => {
    const trimmed = word.trim();
    if (trimmed.length > 4) return lower.includes(trimmed);
    return new RegExp(`(^|[^\\p{L}])${trimmed}`, 'u').test(lower);
  });
}

/** The rules whose food appears in the ingredient lines or the method. */
export function applicableRules(
  ingredientNames: readonly string[],
  steps: readonly MethodStep[],
): SafetyRule[] {
  const haystack = [...ingredientNames, ...steps.map((step) => step.text)].join(' \n ');
  return SAFETY_RULES.filter((rule) => mentions(haystack, rule.keywords));
}

const CORE_TEMPERATURE =
  /(?:core|internal|kern|interna|interno)[^.\d]{0,40}?(\d{2,3})\s*(?:°|º|grad|gradi)?\s*c?|(\d{2,3})\s*(?:°|º)\s*c?[^.]{0,30}?(?:core|internal|kern|interna|interno)/gi;

/** Core temperatures a step's text states, in degrees Celsius. */
export function statedCoreTemps(text: string): number[] {
  const found: number[] = [];
  for (const match of text.matchAll(CORE_TEMPERATURE)) {
    const value = Number(match[1] ?? match[2]);
    if (Number.isFinite(value) && value >= 30 && value <= 120) found.push(value);
  }
  return found;
}

/**
 * Checks an optimized method against the table. `original` and `optimized` are matched by
 * the step text's food words, not by position, because the optimizer may reorder; a step of
 * the optimized method is compared with the original step it came from (`from`, an index
 * into `original`, or null when it is new).
 */
export function validateOptimized(input: {
  ingredientNames: readonly string[];
  original: readonly MethodStep[];
  optimized: readonly (MethodStep & { from: number | null })[];
}): SafetyViolation[] {
  const rules = applicableRules(input.ingredientNames, input.original);
  const violations: SafetyViolation[] = [];
  input.optimized.forEach((step, stepIndex) => {
    const own = rules.filter(
      (rule) =>
        mentions(step.text, rule.keywords) ||
        // a step that only says "cook it" belongs to the food of the recipe
        (rules.length === 1 && rule.id !== 'egg_dish' && rule.id !== 'leftovers'),
    );
    const lowerText = step.text.toLowerCase();
    for (const rule of own) {
      for (const stated of statedCoreTemps(step.text)) {
        if (stated < rule.minCoreC) {
          violations.push({
            kind: 'coreTemperature',
            rule: rule.id,
            stepIndex,
            stated,
            min: rule.minCoreC,
          });
        }
      }
      const word = rule.forbiddenDoneness.find((item) => lowerText.includes(item));
      if (word) violations.push({ kind: 'undercooked', rule: rule.id, stepIndex, word });
      const before = step.from === null ? undefined : input.original[step.from];
      if (before && before.durationMin && step.durationMin !== null) {
        const shorter = step.durationMin < before.durationMin * 0.7;
        const hotter =
          step.temperatureC !== null &&
          before.temperatureC !== null &&
          step.temperatureC >= before.temperatureC + 10;
        if (shorter && !hotter) violations.push({ kind: 'lessHeat', rule: rule.id, stepIndex });
      }
    }
  });
  return violations;
}
