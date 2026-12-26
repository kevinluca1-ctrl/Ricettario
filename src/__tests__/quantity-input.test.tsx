import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { IngredientDialog } from '@/features/recipes/components/IngredientDialog';
import { IngredientList } from '@/features/recipes/components/IngredientList';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import type { IngredientFormItem } from '@/features/recipes/form';
import { emptyIngredient } from '@/features/recipes/form';
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

let kept: IngredientFormItem | null = null;

function Harness({ item }: { item: IngredientFormItem }) {
  const [open, setOpen] = useState(true);
  return (
    <IngredientDialog
      item={open ? item : undefined}
      onDismiss={() => setOpen(false)}
      onSave={(next) => {
        kept = next;
        setOpen(false);
      }}
      language="it"
    />
  );
}

async function show(node: React.ReactElement) {
  const db = await createTestDb();
  runSeed(db);
  await initI18n('en');
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <PreferencesProvider>
          <StaticDatabaseProvider db={db}>{node}</StaticDatabaseProvider>
        </PreferencesProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  return db;
}

const field = () => screen.getByTestId('ingredient-quantity');
const type = (text: string) => act(async () => fireEvent.changeText(field(), text));
const blur = () => act(async () => fireEvent(field(), 'blur', { nativeEvent: {} }));
const tap = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));

describe('the amount of an ingredient', () => {
  beforeEach(async () => {
    kept = null;
    await show(<Harness item={{ ...emptyIngredient(), rawText: 'cipolla' }} />);
  });

  it.each(['1/2', '0.5', '0,5', '½'])('writes %s as ½ once the field is left', async (text) => {
    await type(text);
    expect(field().props.value).toBe(text);
    await blur();
    expect(field().props.value).toBe('½');
    await tap('ingredient-ok');
    expect(kept?.quantity).toBe('½');
  });

  it('takes no letters', async () => {
    await type('1');
    await type('1a');
    expect(field().props.value).toBe('1');
    await type('due');
    expect(field().props.value).toBe('');
  });

  it('offers the fractions the number keyboard does not have', async () => {
    await type('1');
    await tap('fraction-½');
    expect(field().props.value).toBe('1½');
    await tap('fraction-¼');
    expect(field().props.value).toBe('1¼');
    await tap('fraction-¼');
    expect(field().props.value).toBe('1');
  });
});

async function showRecipe(
  ingredients: Parameters<typeof createRecipe>[1]['ingredients'],
  servings: number,
) {
  const db = await createTestDb();
  runSeed(db);
  const id = createRecipe(
    db,
    { title: 'Carbonara', servingsBase: 2, ingredients },
    { languageOriginal: 'it' },
  );
  const rows = getRecipe(db, id)?.ingredients ?? [];
  await show(
    <IngredientList ingredients={rows} baseServings={2} servings={servings} language="it" />,
  );
}

it('reads "1 uovo" when a recipe for two is cooked for one', async () => {
  await showRecipe([{ rawText: 'Uova', quantity: 2, preparation: 'grandi' }], 1);
  expect(screen.getByText('1')).toBeTruthy();
  expect(screen.getByText(/Uovo/)).toBeTruthy();
  expect(screen.getByText(', grande')).toBeTruthy();
});

it('writes halves and quarters of a recipe as ½ and ¼', async () => {
  await showRecipe(
    [
      { rawText: 'Aglio', quantity: 0.5, unit: 'clove' },
      { rawText: 'Limoni', quantity: 0.25 },
      { rawText: 'Farina', quantity: 0.75, unit: 'kg' },
    ],
    2,
  );
  expect(screen.getByText('½ spicchio')).toBeTruthy();
  expect(screen.getByText('¼')).toBeTruthy();
  expect(screen.getByText(/Limone/)).toBeTruthy();
  expect(screen.getByText('¾ kg')).toBeTruthy();
});
