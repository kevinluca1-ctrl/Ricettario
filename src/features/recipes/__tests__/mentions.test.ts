/** @jest-environment node */
import { findMentions, flowPieces, prepareMentions, type MentionFood } from '../mentions';

const food = (id: string, names: string[], category: string | null = null): MentionFood => ({
  id,
  category,
  names,
});

/** The step with its marks written as [word|food]. */
const marked = (text: string, foods: MentionFood[]) =>
  findMentions(text, prepareMentions(foods))
    .map((part) => (part.food ? `[${part.text}|${part.food.id}]` : part.text))
    .join('');

const onion = food('onion', ['Zwiebel']);
const egg = food('egg', ['Ei']);
const oil = food('olive_oil', ['Olivenöl']);
const garlic = food('garlic', ['Knoblauch']);

describe('ingredients in the text of a step', () => {
  it('finds them in the plural, with umlauts and in any case', () => {
    expect(marked('Zwiebeln würfeln, ÄPFEL schälen.', [onion, food('apple', ['Apfel'])])).toBe(
      '[Zwiebeln|onion] würfeln, [ÄPFEL|apple] schälen.',
    );
    expect(
      marked('Beat the eggs. Slice the tomatoes.', [
        food('egg', ['Egg']),
        food('tomato', ['Tomato']),
      ]),
    ).toBe('Beat the [eggs|egg]. Slice the [tomatoes|tomato].');
    expect(
      marked('Unire i pomodori e le uova.', [food('tomato', ['Pomodoro']), food('egg', ['Uovo'])]),
    ).toBe('Unire i [pomodori|tomato] e le [uova|egg].');
  });

  it('never marks a part of another word', () => {
    expect(marked('Ein Eisbad und eine Reibe, drei Seiten.', [egg])).toBe(
      'Ein Eisbad und eine Reibe, drei Seiten.',
    );
    expect(marked('Eier trennen, ein Ei behalten.', [egg])).toBe(
      '[Eier|egg] trennen, ein [Ei|egg] behalten.',
    );
    expect(marked('Heat the ice.', [food('rice', ['Rice'])])).toBe('Heat the ice.');
  });

  it('takes the longest name', () => {
    expect(
      marked('Add the tomato paste to the tomatoes.', [
        food('tomato', ['Tomato']),
        food('paste', ['Tomato paste']),
      ]),
    ).toBe('Add the [tomato paste|paste] to the [tomatoes|tomato].');
    expect(marked("Un filo d'olio d'oliva.", [food('olive_oil', ["Olio d'oliva"])])).toBe(
      "Un filo d'[olio d'oliva|olive_oil].",
    );
  });

  it('leaves another food made of it alone', () => {
    expect(marked('Pour the tomato sauce over it.', [food('tomato', ['Tomato'])])).toBe(
      'Pour the tomato sauce over it.',
    );
  });

  it('understands the short name, but only when it can mean one food', () => {
    expect(marked('Das Öl erhitzen.', [oil])).toBe('Das [Öl|olive_oil] erhitzen.');
    expect(marked('Das Öl erhitzen.', [oil, food('rapeseed_oil', ['Rapsöl'])])).toBe(
      'Das Öl erhitzen.',
    );
    expect(marked('Drain the pasta.', [food('spaghetti', ['Spaghetti'], 'pasta')])).toBe(
      'Drain the [pasta|spaghetti].',
    );
    expect(
      marked('Die Butter schmelzen.', [
        food('butter', ['Butter']),
        food('peanut_butter', ['Erdnussbutter']),
      ]),
    ).toBe('Die [Butter|butter] schmelzen.');
  });

  it('knows pieces written in one word', () => {
    expect(marked('Knoblauchzehen und Zwiebelwürfel anbraten.', [garlic, onion])).toBe(
      '[Knoblauchzehen|garlic] und [Zwiebelwürfel|onion] anbraten.',
    );
  });

  it('never changes the text', () => {
    const text = 'Öl (heiß!) mit „Zwiebeln“, Ei\nund  Knoblauch: 2-3 Min.';
    const parts = findMentions(text, prepareMentions([oil, onion, egg, garlic]));
    expect(parts.map((part) => part.text).join('')).toBe(text);
    expect(parts.filter((part) => part.food)).toHaveLength(4);
  });

  it('keeps commas and brackets at the pill when lines wrap', () => {
    const parts = findMentions('Mit (Zwiebeln), dann\nEi.', prepareMentions([onion, egg]));
    expect(flowPieces(parts)).toEqual([
      { kind: 'word', text: 'Mit ' },
      { kind: 'food', before: '(', text: 'Zwiebeln', after: '),', space: true, food: onion },
      { kind: 'word', text: 'dann' },
      { kind: 'break' },
      { kind: 'food', before: '', text: 'Ei', after: '.', space: false, food: egg },
    ]);
  });
});
