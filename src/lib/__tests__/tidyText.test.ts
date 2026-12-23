import { tidyText, tidyTextMap, tidyValue } from '../tidyText';

describe('tidyText', () => {
  it.each([
    ['Mix well.  Then rest,   briefly. ', 'Mix well. Then rest, briefly.'],
    [' Tiramisu ', 'Tiramisu'],
    ['a\t\tb', 'a b'],
    ['a\u00a0 b', 'a b'],
    ['   ', ''],
  ])('%j becomes %j', (typed, saved) => expect(tidyText(typed)).toBe(saved));

  it('keeps line breaks and paragraphs, without spaces around them', () => {
    expect(tidyText('One. \r\n\r\n  Two.\t\nThree.  ')).toBe('One.\n\nTwo.\nThree.');
  });
  it('keeps a single unbreakable space, as in 180 °C', () => {
    expect(tidyText('180\u00a0°C')).toBe('180\u00a0°C');
  });
  it('tidies the texts inside a stored value and leaves the rest alone', () => {
    expect(tidyValue([{ rawText: 'red  onion ', ingredientId: null, n: 2 }])).toEqual([
      { rawText: 'red onion', ingredientId: null, n: 2 },
    ]);
    expect(tidyTextMap({ 'Mix  it. ': 'Alles  mischen. ' })).toEqual({
      'Mix it.': 'Alles mischen.',
    });
  });
});
