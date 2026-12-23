import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { PaperProvider } from 'react-native-paper';

import type { PhotoRow } from '@/db/repositories/recipes';
import { StepPhotos } from '@/features/cooking/StepPhotos';
import { initI18n } from '@/i18n';
import { lightTheme } from '@/theme';

const photo = (id: string, width: number, height: number) =>
  ({ id, width, height, uriLocal: `file:///${id}.jpg`, thumbUri: null }) as PhotoRow;

// Found on the phone (2026-12-22): a picture of 660 x 170 lost its left and right side.
it('shows a very wide step photo whole while cooking, and turned on the full screen', async () => {
  await initI18n('en');
  await render(
    <PaperProvider theme={lightTheme}>
      <StepPhotos photos={[photo('strip', 660, 170), photo('normal', 400, 300)]} />
    </PaperProvider>,
  );
  const shape = (index: number) => {
    const image = screen.getByTestId(`cook-step-image-${index}`);
    const { width, height } = StyleSheet.flatten(image.props.style);
    return width / height;
  };
  expect(shape(0)).toBeCloseTo(660 / 170, 1);
  expect(shape(1)).toBeCloseTo(4 / 3, 1);
  await fireEvent.press(screen.getByTestId('cook-step-photo-0'));
  expect(screen.getAllByTestId('photo-viewer-turned')).toHaveLength(1);
});
