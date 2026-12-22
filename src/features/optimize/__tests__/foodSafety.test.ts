/** @jest-environment node */
import {
  applicableRules,
  statedCoreTemps,
  validateOptimized,
  type MethodStep,
} from '../foodSafety';

const step = (
  text: string,
  temperatureC: number | null = null,
  durationMin: number | null = null,
): MethodStep => ({
  text,
  temperatureC,
  durationMin,
});

describe('food safety table', () => {
  it('finds the foods of a recipe in three languages', () => {
    const ids = (names: string[], steps: MethodStep[] = []) =>
      applicableRules(names, steps).map((rule) => rule.id);
    expect(ids(['Hähnchenbrust'])).toContain('poultry');
    expect(ids(['pollo'])).toContain('poultry');
    expect(ids(['Hackfleisch'])).toContain('minced');
    expect(ids(['Spaghetti'], [step('Mit Eiern mischen.')])).toContain('egg_dish');
    expect(ids(['Tomaten', 'Basilikum'])).toEqual([]);
    // Short words must start a word: avocado is not goose, Zutaten are not duck.
    expect(ids(['Avocado', 'Zutaten', 'Computer'])).toEqual([]);
    expect(ids(['Rinderhackfleisch'])).toContain('minced');
    expect(ids(['Entenbrust'])).toContain('poultry');
  });

  it('reads stated core temperatures', () => {
    expect(statedCoreTemps('Bake until the core temperature reaches 65 °C.')).toEqual([65]);
    expect(statedCoreTemps('Kerntemperatur von 72 Grad erreichen')).toEqual([72]);
    expect(statedCoreTemps('Heat the oven to 180 °C.')).toEqual([]);
  });

  const original = [step('Roast the chicken at 200 °C.', 200, 60)];
  const names = ['chicken'];

  it('rejects a core temperature below the minimum', () => {
    const violations = validateOptimized({
      ingredientNames: names,
      original,
      optimized: [
        { ...step('Roast the chicken until the internal temperature is 65 °C.', 200, 60), from: 0 },
      ],
    });
    expect(violations).toEqual([
      { kind: 'coreTemperature', rule: 'poultry', stepIndex: 0, stated: 65, min: 74 },
    ]);
  });

  it('accepts a core temperature at or above the minimum', () => {
    expect(
      validateOptimized({
        ingredientNames: names,
        original,
        optimized: [{ ...step('Roast until the core reaches 75 °C.', 200, 55), from: 0 }],
      }),
    ).toEqual([]);
  });

  it('rejects rare poultry and minced meat', () => {
    const v = validateOptimized({
      ingredientNames: ['Hackfleisch'],
      original: [step('Das Hackfleisch braten.', null, 10)],
      optimized: [{ ...step('Das Hackfleisch nur kurz braten, innen blutig lassen.'), from: 0 }],
    });
    expect(v.map((item) => item.kind)).toContain('undercooked');
  });

  it('rejects clearly less heating, but allows a shorter time at a hotter setting', () => {
    const shorter = validateOptimized({
      ingredientNames: names,
      original,
      optimized: [{ ...step('Roast the chicken at 200 °C.', 200, 30), from: 0 }],
    });
    expect(shorter).toEqual([{ kind: 'lessHeat', rule: 'poultry', stepIndex: 0 }]);
    const hotter = validateOptimized({
      ingredientNames: names,
      original,
      optimized: [{ ...step('Roast the chicken at 220 °C.', 220, 40), from: 0 }],
    });
    expect(hotter).toEqual([]);
  });

  it('leaves recipes without risky foods alone', () => {
    expect(
      validateOptimized({
        ingredientNames: ['flour', 'sugar'],
        original: [step('Bake.', 180, 30)],
        optimized: [{ ...step('Bake at 150 °C until golden, internal 60 °C.', 150, 10), from: 0 }],
      }),
    ).toEqual([]);
  });
});
