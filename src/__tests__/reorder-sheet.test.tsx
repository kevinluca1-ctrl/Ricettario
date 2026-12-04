import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { ReorderSheet } from '@/features/recipes/components/ReorderSheet';
import { lightTheme } from '@/theme';

type Row = { key: string; label: string };
const rows: Row[] = [
  { key: 'a', label: 'Flour' },
  { key: 'b', label: 'Eggs' },
  { key: 'c', label: 'Salt' },
];

async function open(onDone = jest.fn(), onCancel = jest.fn()) {
  await render(
    <PaperProvider theme={lightTheme}>
      <ReorderSheet
        title="Ingredients"
        items={rows}
        keyOf={(row) => row.key}
        renderLabel={(row, index) => <Text>{`${index + 1}. ${row.label}`}</Text>}
        onDone={onDone}
        onCancel={onCancel}
      />
    </PaperProvider>,
  );
  return { onDone, onCancel };
}

async function moveRow(index: number, actionName: 'moveUp' | 'moveDown') {
  await act(async () =>
    fireEvent(screen.getByTestId(`reorder-row-${index}`), 'accessibilityAction', {
      nativeEvent: { actionName },
    }),
  );
}

describe('ReorderSheet', () => {
  it('offers only the moves that are possible', async () => {
    await open();
    const names = (index: number) =>
      (
        screen.getByTestId(`reorder-row-${index}`).props.accessibilityActions as { name: string }[]
      ).map((action) => action.name);
    expect(names(0)).toEqual(['moveDown']);
    expect(names(1)).toEqual(['moveUp', 'moveDown']);
    expect(names(2)).toEqual(['moveUp']);
  });

  it('moves rows with the accessibility actions and returns the new order', async () => {
    const { onDone } = await open();
    await moveRow(0, 'moveDown');
    expect(screen.getByText('1. Eggs')).toBeTruthy();
    expect(screen.getByText('2. Flour')).toBeTruthy();
    await moveRow(2, 'moveUp');
    fireEvent.press(screen.getByTestId('reorder-done'));
    expect(onDone).toHaveBeenCalledWith([rows[1], rows[2], rows[0]]);
  });

  it('returns the original order when nothing moved', async () => {
    const { onDone } = await open();
    fireEvent.press(screen.getByTestId('reorder-done'));
    expect(onDone).toHaveBeenCalledWith(rows);
  });
});
