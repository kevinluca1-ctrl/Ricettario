/** @jest-environment node */
import { parseAmount, parseIngredientLine } from '../ingredientLine';

/** Lines as real sites write them (Chefkoch, EAT SMARTER, GialloZafferano, Misya, BBC Good Food). */
const CASES: [string, Partial<ReturnType<typeof parseIngredientLine>>][] = [
  [
    '400 g  Spaghetti ',
    { quantity: 400, unit: 'g', name: 'Spaghetti', rawText: '400 g Spaghetti' },
  ],
  ['2 EL  Olivenöl ', { quantity: 2, unit: 'tbsp', name: 'Olivenöl' }],
  ['0.5 Bund  Schnittlauch ', { quantity: 0.5, unit: 'bunch', name: 'Schnittlauch' }],
  ['2   Knoblauchzehen ', { quantity: 2, unit: null, name: 'Knoblauchzehen' }],
  ['   Salz ', { quantity: null, unit: null, name: 'Salz' }],
  ['1 Pck. Vanillinzucker', { quantity: 1, unit: 'pack', name: 'Vanillinzucker' }],
  ['350 g Weizenmehl Type 405', { quantity: 350, unit: 'g', name: 'Weizenmehl Type 405' }],
  ['5 Ei(er), Größe M', { quantity: 5, name: 'Eier', preparation: 'Größe M' }],
  [
    '3 große Äpfel (ca. 700 g)',
    { quantity: 3, unit: null, name: 'große Äpfel', preparation: 'ca. 700 g' },
  ],
  ['Fett für das Blech', { quantity: null, unit: null, name: 'Fett für das Blech' }],
  ['Spaghetti 320 g', { quantity: 320, unit: 'g', name: 'Spaghetti' }],
  [
    'Tuorli (di uova medie) 6',
    { quantity: 6, unit: null, name: 'Tuorli', preparation: 'di uova medie' },
  ],
  ['Pecorino Romano DOP 50 g', { quantity: 50, unit: 'g', name: 'Pecorino Romano DOP' }],
  ['Pepe nero q.b.', { quantity: null, unit: 'to_taste', name: 'Pepe nero' }],
  ['400 gr di savoiardi', { quantity: 400, unit: 'g', name: 'savoiardi' }],
  ['6 cucchiai di zucchero', { quantity: 6, unit: 'tbsp', name: 'zucchero' }],
  ['12 tazzine di caffè', { quantity: 12, unit: null, unitText: 'tazzine', name: 'caffè' }],
  ['100g pancetta', { quantity: 100, unit: 'g', name: 'pancetta' }],
  ['3 large eggs', { quantity: 3, unit: null, name: 'large eggs' }],
  ['1 1/2 cups flour', { quantity: 1.5, unit: 'cup', name: 'flour' }],
  ['1/2 tsp salt', { quantity: 0.5, unit: 'tsp', name: 'salt' }],
  ['½ TL Salz', { quantity: 0.5, unit: 'tsp', name: 'Salz' }],
  ['1½ l Milch', { quantity: 1.5, unit: 'l', name: 'Milch' }],
  ['0,5 kg Kartoffeln', { quantity: 0.5, unit: 'kg', name: 'Kartoffeln' }],
  ['2-3 EL Mehl', { quantity: 2, quantityMax: 3, unit: 'tbsp', name: 'Mehl' }],
  ['2 oder 3 Eier', { quantity: 2, quantityMax: 3, name: 'Eier' }],
  ['1 Dose (400 g) Tomaten', { quantity: 1, unit: 'can', name: 'Tomaten', preparation: '400 g' }],
  ['1 Msp. Muskat', { quantity: 1, unit: null, unitText: 'Msp.', name: 'Muskat' }],
  ['1 Becher Sahne', { quantity: 1, unitText: 'Becher', name: 'Sahne' }],
  ['2 Zwiebel(n), fein gehackt', { quantity: 2, name: 'Zwiebeln', preparation: 'fein gehackt' }],
  ['Petersilie (optional)', { name: 'Petersilie', optional: true, preparation: null }],
  ['Salz nach Geschmack', { name: 'Salz', unit: 'to_taste' }],
  ['a pinch of salt', { quantity: null, name: 'a pinch of salt' }],
  ['3 gelbe Paprika', { quantity: 3, unit: null, name: 'gelbe Paprika' }],
  ['2 Lauchstangen', { quantity: 2, unit: null, name: 'Lauchstangen' }],
  ['Mehl Type 405', { quantity: null, name: 'Mehl Type 405' }],
];

describe('ingredient line reader', () => {
  it.each(CASES)('reads %j', (line, expected) => {
    expect(parseIngredientLine(line)).toMatchObject(expected);
  });

  it('keeps the line as written and never returns an empty name', () => {
    const line = parseIngredientLine('  2   EL   Öl ');
    expect(line.rawText).toBe('2 EL Öl');
    expect(parseIngredientLine('250 g').name).toBe('250 g');
  });

  it('reads amounts with fractions and decimal commas', () => {
    expect(parseAmount('1 1/2')).toBe(1.5);
    expect(parseAmount('3/4')).toBe(0.75);
    expect(parseAmount('2½')).toBe(2.5);
    expect(parseAmount('0,25')).toBe(0.25);
    expect(parseAmount('1/0')).toBeNull();
    expect(parseAmount('0')).toBeNull();
  });
});
