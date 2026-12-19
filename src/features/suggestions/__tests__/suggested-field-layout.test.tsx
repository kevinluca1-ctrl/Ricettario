import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';
import { NARROW_BOX, SuggestedField } from '../components/SuggestedField';

async function show() {
  await initI18n('en');
  await render(
    <PaperProvider theme={lightTheme}>
      <SuggestedField source="ai" onKeep={() => {}} testID="s">
        <Text>field</Text>
      </SuggestedField>
    </PaperProvider>,
  );
}
const note = () => StyleSheet.flatten(screen.getByTestId('s-note').props.style);

// Phone bug (2026-12-19): in the narrow Prep and Cook boxes the note broke inside words
// ("Sug ge sted fro m") because it shared one row with the icon and the button.
describe('suggested field layout', () => {
  it('lets the button drop below the note in a narrow box', async () => {
    await show();
    await fireEvent(screen.getByTestId('s'), 'layout', {
      nativeEvent: { layout: { width: NARROW_BOX - 100, height: 80 } },
    });
    expect(note().flexWrap).toBe('wrap');
  });

  it('keeps one row in a wide box', async () => {
    await show();
    await fireEvent(screen.getByTestId('s'), 'layout', {
      nativeEvent: { layout: { width: NARROW_BOX + 100, height: 80 } },
    });
    expect(note().flexWrap).toBeUndefined();
  });
});
