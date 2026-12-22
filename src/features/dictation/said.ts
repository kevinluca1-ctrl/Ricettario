// Did the user really say it? The AI quotes the words a value came from; our code looks them up
// in the transcript (ADR-0020). A quote that is not there, or an amount whose number was never
// spoken, does not count as said. Pure, for German, English and Italian.
import { fold } from '@/features/search/text';

const words = (text: string): string[] => fold(text).split(' ').filter(Boolean);

/** Words the reader may leave out between two quoted ones ("äh", "so ungefähr"). */
const MAX_GAP = 3;

/** The quoted words appear in the transcript, in this order and close together. */
export function wasSaid(quote: string | null | undefined, transcript: string): boolean {
  const wanted = words(quote ?? '');
  if (wanted.length === 0) return false;
  const said = words(transcript);
  return said.some((word, start) => {
    if (word !== wanted[0]) return false;
    let at = start;
    return wanted.slice(1).every((next) => {
      const found = said.slice(at + 1, at + 2 + MAX_GAP).indexOf(next);
      if (found < 0) return false;
      at += found + 1;
      return true;
    });
  });
}

/** A single name ("Weihnachten") was said, also inside a compound or with another ending. */
export function nameWasSaid(name: string, transcript: string): boolean {
  const said = words(transcript);
  const wanted = words(name).filter((word) => word.length > 2);
  return (
    wanted.length > 0 &&
    wanted.every((word) => {
      const stem = word.length > 5 ? word.slice(0, -2) : word;
      return said.some((other) => other === word || (stem.length > 3 && other.startsWith(stem)));
    })
  );
}

// prettier-ignore
const MORPHEMES: readonly [string, number][] = Object.entries({
  // German
  null: 0, ein: 1, eins: 1, eine: 1, einen: 1, einem: 1, einer: 1, zwei: 2, zwo: 2, drei: 3, vier: 4,
  fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwoelf: 12, sechzehn: 16,
  siebzehn: 17, zwanzig: 20, dreissig: 30, vierzig: 40, fuenfzig: 50, sechzig: 60, siebzig: 70,
  achtzig: 80, neunzig: 90, hundert: 100, tausend: 1000, dutzend: 12, und: 0,
  // English
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, dozen: 12,
  // Italian
  un: 1, uno: 1, una: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9,
  dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16,
  diciassette: 17, diciotto: 18, diciannove: 19, venti: 20, vent: 20, trenta: 30, trent: 30,
  quaranta: 40, quarant: 40, cinquanta: 50, cinquant: 50, sessanta: 60, sessant: 60, settanta: 70,
  settant: 70, ottanta: 80, ottant: 80, novanta: 90, novant: 90, cento: 100, mille: 1000,
  mila: 1000, dozzina: 12,
})
  // Folded like the words they are compared with.
  .map(([text, value]): [string, number] => [fold(text), value])
  .sort(([a], [b]) => b.length - a.length);

// prettier-ignore
const PARTS: Readonly<Record<string, number>> = {
  halb: 0.5, halbe: 0.5, halben: 0.5, halber: 0.5, halbes: 0.5, half: 0.5, mezzo: 0.5, mezza: 0.5,
  viertel: 0.25, quarter: 0.25, quarto: 0.25, dreiviertel: 0.75, anderthalb: 1.5,
};

/** "zweihundertfuenfzig" and "duecentocinquanta" as their parts, or null when it is no number. */
function morphemes(word: string): number[] | null {
  if (word === '') return [];
  for (const [text, value] of MORPHEMES) {
    if (!word.startsWith(text)) continue;
    const rest = morphemes(word.slice(text.length));
    if (rest) return [value, ...rest];
  }
  return null;
}

function combine(parts: readonly number[]): number {
  let total = 0;
  let current = 0;
  for (const part of parts) {
    if (part === 1000) {
      total += (current || 1) * 1000;
      current = 0;
    } else if (part === 100) current = (current || 1) * 100;
    else current += part;
  }
  return total + current;
}

function wordNumber(word: string): number | null {
  if (word in PARTS) return PARTS[word] ?? null;
  const half = /^(.+)einhalb$/.exec(word);
  if (half) {
    const whole = wordNumber(half[1] ?? '');
    return whole === null ? null : whole + 0.5;
  }
  const parts = morphemes(word);
  return parts && word !== 'und' ? combine(parts) : null;
}

/** Every number in the words, as digits or spelled out, also "2 x 500" multiplied. */
export function saidNumbers(quote: string): number[] {
  const numbers: number[] = [];
  const text = quote
    .toLowerCase()
    .replace(/½/g, ' 0.5 ')
    .replace(/¼/g, ' 0.25 ')
    .replace(/¾/g, ' 0.75 ')
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_all, a: string, b: string) =>
      Number(b) > 0 ? ` ${Number(a) / Number(b)} ` : ' ',
    );
  const tokens = text.match(/\d+(?:[.,]\d+)*|\p{L}+/gu) ?? [];
  let run: number[] = [];
  const endRun = () => {
    // "two hundred fifty" is one number, "2 x 500" two of them.
    if (run.length > 1)
      numbers.push(
        combine(run),
        run.reduce((a, b) => a * b, 1),
      );
    run = [];
  };
  for (const token of tokens) {
    if (/^\d/.test(token)) {
      const thousands = /^\d{1,3}(?:[.,]\d{3})+$/.test(token);
      const plain = Number(token.replace(',', '.'));
      if (Number.isFinite(plain)) {
        numbers.push(plain);
        run.push(plain);
      }
      if (thousands) numbers.push(Number(token.replace(/[.,]/g, '')));
      continue;
    }
    const value = wordNumber(fold(token));
    if (value === null) {
      if (!['x', 'mal', 'times', 'per'].includes(token)) endRun();
      continue;
    }
    numbers.push(value);
    run.push(value);
  }
  endRun();
  return numbers;
}

const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 0.001);
/** Kilograms said, grams written; hours said, minutes written. */
const LARGE_UNIT =
  /\b(kg|kilo|kilos|kilogramm|kilogram|kilograms|chilo|chili|l|liter|litre|litres|liters|litro|litri)\b/;
const SMALL_UNIT =
  /\b(g|gr|gramm|gram|grams|grammo|grammi|ml|milliliter|millilitre|millilitres|milliliters|millilitri)\b/;
const TIME_FACTORS = [1, 60, 24 * 60];
const POUND = /\b(pfund|pound|pounds)\b/;

/** The amount follows from a number that was spoken. */
export function amountWasSaid(value: number, quote: string): boolean {
  const numbers = saidNumbers(quote);
  const text = fold(quote.replace(/(\d)(\p{L})/gu, '$1 $2'));
  const factors = [1];
  if (LARGE_UNIT.test(text)) factors.push(1000);
  if (SMALL_UNIT.test(text)) factors.push(0.001);
  if (POUND.test(text)) factors.push(500, 0.5);
  return numbers.some((said) => factors.some((factor) => close(said * factor, value)));
}

/** The minutes follow from the spoken time; "eine Stunde zwanzig" is 80. */
export function minutesWereSaid(value: number, quote: string): boolean {
  const numbers = saidNumbers(quote);
  return (
    numbers.some((said) => TIME_FACTORS.some((factor) => close(said * factor, value))) ||
    numbers.some((hours) => numbers.some((rest) => close(hours * 60 + rest, value)))
  );
}

/** The numbers written with digits, each on its own. */
export const digitNumbers = (text: string): number[] =>
  (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((digits) => Number(digits.replace(',', '.')));

/** Numbers written as digits in a text that were never spoken. */
export function unsaidNumbers(text: string, transcript: string): number[] {
  const said = saidNumbers(transcript);
  return digitNumbers(text).filter(
    (number) => !said.some((other) => close(other, number) || close(other * 60, number)),
  );
}
