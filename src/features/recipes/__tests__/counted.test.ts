import { countedName, countedPreparation } from '../counted';

describe('countedName', () => {
  it.each([
    ['Uova', 1, 'it', 'Uovo'],
    ['uova', 0.5, 'it', 'uovo'],
    ['Uova', 2, 'it', 'Uova'],
    ['Uovo', 3, 'it', 'Uova'],
    ['uova grandi', 1, 'it', 'uovo grande'],
    ['uova medie', 1, 'it', 'uovo medio'],
    ['cipolle rosse', 1, 'it', 'cipolla rossa'],
    ['cipolla bianca', 2, 'it', 'cipolle bianche'],
    ['cosce di pollo', 1, 'it', 'coscia di pollo'],
    ['fichi freschi', 1, 'it', 'fico fresco'],
    ['grosse patate', 1, 'it', 'grossa patata'],
  ] as const)('Italian: %s with %s', (name, quantity, language, text) => {
    expect(countedName(name, quantity, null, language)).toBe(text);
  });

  it.each([
    ['Eier', 1, 'Ei'],
    ['Ei', 2, 'Eier'],
    ['große Eier', 1, 'großes Ei'],
    ['großes Ei', 2, 'große Eier'],
    ['reife Äpfel', 1, 'reifer Apfel'],
    ['Rote Zwiebeln', 1, 'Rote Zwiebel'],
    ['Gemüsezwiebeln', 0.5, 'Gemüsezwiebel'],
    ['Bio-Zitronen', 1, 'Bio-Zitrone'],
    ['Lorbeerblätter', 1, 'Lorbeerblatt'],
    ['Bio-Eier', 1, 'Bio-Ei'],
    // The same word for one and many.
    ['Brötchen', 1, 'Brötchen'],
    ['Haferbrei', 2, 'Haferbrei'],
  ])('German: %s with %s', (name, quantity, text) => {
    expect(countedName(name, quantity, null, 'de')).toBe(text);
  });

  it.each([
    ['Eggs', 1, 'Egg'],
    ['large eggs', 1, 'large egg'],
    ['egg whites', 1, 'egg white'],
    ['bay leaves', 1, 'bay leaf'],
    ['lemon', 1.5, 'lemons'],
    ['strawberries', 1, 'strawberry'],
    ['cream', 2, 'cream'],
  ])('English: %s with %s', (name, quantity, text) => {
    expect(countedName(name, quantity, null, 'en')).toBe(text);
  });

  it('follows the language of the text: "Banane" is one in German and many in Italian', () => {
    expect(countedName('Banane', 2, null, 'de')).toBe('Bananen');
    expect(countedName('Banane', 2, null, 'it')).toBe('Banane');
    expect(countedName('Banane', 1, null, 'it')).toBe('Banana');
  });

  it('knows a word also when the recipe says another language', () => {
    expect(countedName('Uova', 1, null, 'de')).toBe('Uovo');
  });

  it.each([
    ['Handvoll Himbeeren', 1, 'de'],
    ['Tasse Kirschen', 0.5, 'de'],
    ['handful raspberries', 1, 'en'],
    ['Zucchini', 1, 'de'],
    ['zucchini', 1, 'en'],
    ['Peperoni', 1, 'de'],
    ['avocado', 2, 'it'],
  ] as const)('leaves %s (%s, %s) as written', (name, quantity, language) => {
    expect(countedName(name, quantity, null, language)).toBe(name);
  });

  it('changes nothing without an amount or with a unit of weight', () => {
    expect(countedName('Uova', null, null, 'it')).toBe('Uova');
    expect(countedName('Tomaten', 1, 'kg', 'de')).toBe('Tomaten');
    expect(countedName('Tomaten', 1, 'can', 'de')).toBe('Tomaten');
    expect(countedName('Eier', 1, 'pc', 'de')).toBe('Ei');
  });
});

describe('countedPreparation', () => {
  it.each([
    ['uova', 1, 'grandi, sbattute', 'grande, sbattuto'],
    ['cipolle', 1, 'tritate finemente', 'tritata finemente'],
    ['cipolla', 2, 'tritata', 'tritate'],
    // "calda" belongs to the pan, not to the onion.
    ['cipolla', 2, 'in padella calda', 'in padella calda'],
    ['uova', 2, 'grandi', 'grandi'],
  ])('%s with %s: %s', (name, quantity, preparation, text) => {
    expect(countedPreparation(preparation, name, quantity, null, 'it')).toBe(text);
  });

  it('leaves German and English as written', () => {
    expect(countedPreparation('fein gehackt', 'Zwiebeln', 1, null, 'de')).toBe('fein gehackt');
    expect(countedPreparation('beaten', 'eggs', 1, null, 'en')).toBe('beaten');
  });
});
