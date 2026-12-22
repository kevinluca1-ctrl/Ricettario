import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme';
import { EmptyState } from '@/ui';

// Found on the phone: "Your recipe book is empty" lost its last word, because the title was only
// as wide as its measured letters and Android drew the bold ones wider.
it('gives the empty state texts the full width', async () => {
  await render(
    <PaperProvider theme={lightTheme}>
      <EmptyState icon="book" title="Your recipe book is empty" body="Add one." />
    </PaperProvider>,
  );
  for (const text of ['Your recipe book is empty', 'Add one.']) {
    const style = StyleSheet.flatten(screen.getByText(text).props.style);
    expect(style).toMatchObject({ alignSelf: 'stretch', textAlign: 'center' });
  }
});
