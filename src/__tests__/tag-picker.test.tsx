import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { PaperProvider } from 'react-native-paper';

import { StaticDatabaseProvider } from '@/db/DatabaseProvider';
import { listTerms } from '@/db/repositories/terms';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { FilterSheet } from '@/features/recipes/components/FilterSheet';
import { TermField } from '@/features/recipes/components/TermPicker';
import { initI18n } from '@/i18n';
import { LanguageProvider } from '@/i18n/LanguageProvider';
import { lightTheme } from '@/theme';

let db: AppDb;
beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
  await initI18n('en');
});

const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
const type = (text: string) =>
  act(async () => fireEvent.changeText(screen.getByTestId('picker-search-tag'), text));

function Tags({ start, onTags }: { start: string[]; onTags: (ids: string[]) => void }) {
  const [value, setValue] = useState(start);
  return (
    <TermField
      kind="tag"
      multiple
      label="Tags"
      value={value}
      onChange={(ids) => {
        setValue(ids);
        onTags(ids);
      }}
      testID="pick-tags"
    />
  );
}

async function open(start: string[] = []) {
  const onTags = jest.fn();
  await render(
    <LanguageProvider initialPreference="en" initialLanguage="en">
      <PaperProvider theme={lightTheme}>
        <StaticDatabaseProvider db={db}>
          <Tags start={start} onTags={onTags} />
        </StaticDatabaseProvider>
      </PaperProvider>
    </LanguageProvider>,
  );
  await press('pick-tags');
  return onTags;
}

describe('the tag picker', () => {
  it('has the eight groups, one open at a time', async () => {
    await open();
    expect(screen.getAllByTestId(/^tag-group-/).map((row) => row.props.testID)).toEqual([
      'tag-group-effort',
      'tag-group-occasion',
      'tag-group-feast',
      'tag-group-season',
      'tag-group-technique',
      'tag-group-character',
      'tag-group-main_ingredient',
      'tag-group-history',
    ]);
    expect(screen.getByTestId('term-tag.under_30_min')).toBeTruthy();
    await press('tag-group-feast');
    expect(screen.getByTestId('term-tag.easter')).toBeTruthy();
    expect(screen.queryByTestId('term-tag.under_30_min')).toBeNull();
  });

  it('shows on top what the recipe has, and takes it off there', async () => {
    const onTags = await open(['tag.easter', 'tag.baked']);
    expect(screen.getByText('In this recipe')).toBeTruthy();
    await press('in-recipe-tag.easter-close');
    expect(onTags).toHaveBeenLastCalledWith(['tag.baked']);
    await press('tag-group-season');
    await press('term-tag.spring');
    expect(onTags).toHaveBeenLastCalledWith(['tag.baked', 'tag.spring']);
    expect(screen.getByTestId('in-recipe-tag.spring')).toBeTruthy();
  });

  it('finds a tag in every group, by an old name too', async () => {
    await open();
    await type('quick');
    expect(screen.getByTestId('term-tag.under_30_min')).toBeTruthy();
    // It exists under another name: no second one is offered.
    expect(screen.queryByTestId('picker-add-tag')).toBeNull();
  });

  it('makes a tag of one’s own, which gets the last group', async () => {
    const onTags = await open();
    await type('Nonna Pina');
    await press('picker-add-tag');
    const own = listTerms(db, 'tag').at(-1)!;
    expect(onTags).toHaveBeenLastCalledWith([own.id]);
    await press('tag-group-custom');
    expect(screen.getByTestId(`term-${own.id}`)).toBeTruthy();
  });
});

it('the filter shows many tags under the names of their groups', async () => {
  const options = Array.from({ length: 12 }, (_, i) => ({
    value: `t${i}`,
    label: `Tag ${i}`,
    section: i < 6 ? 'Season' : 'Occasion',
  }));
  const group = { key: 'tag', label: 'Tag', options, value: undefined, onChange: jest.fn() };
  await render(
    <PaperProvider theme={lightTheme}>
      <FilterSheet visible groups={[group]} rows={[]} count={3} onDismiss={jest.fn()} />
    </PaperProvider>,
  );
  expect(screen.queryByText('Season')).toBeNull();
  await press('filter-more-tag');
  expect(screen.getByText('Season')).toBeTruthy();
  expect(screen.getByText('Occasion')).toBeTruthy();
  expect(screen.getByTestId('filter-tag-t11')).toBeTruthy();
});
