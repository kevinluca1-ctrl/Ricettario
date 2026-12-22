import { fireEvent, render, screen } from '@testing-library/react-native';

import { CroppedImage } from '../CroppedImage';

jest.mock('expo-image', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  return { Image: (props: object) => <View testID="img" {...props} /> };
});

const shown = () => screen.getByTestId('img').props.source;

describe('cropped image fallback', () => {
  // Phone bug (2026-12-19): a list thumbnail whose file was gone left a blank box for good.
  it('shows the full photo when the thumbnail cannot be loaded', async () => {
    await render(
      <CroppedImage
        uri="file:///thumbs/a.jpg"
        fallbackUri="file:///photos/a.jpg"
        size={{ width: null, height: null }}
        crop={null}
        aspect={1}
      />,
    );
    expect(shown()).toEqual({ uri: 'file:///thumbs/a.jpg' });
    await fireEvent(screen.getByTestId('img'), 'error');
    expect(shown()).toEqual({ uri: 'file:///photos/a.jpg' });
  });

  it('does the same for a cropped photo once it has a box to draw in', async () => {
    await render(
      <CroppedImage
        testID="box"
        uri="file:///thumbs/b.jpg"
        fallbackUri="file:///photos/b.jpg"
        size={{ width: 1024, height: 1024 }}
        crop={{ x: 0, y: 0.125, w: 1, h: 0.75 }}
        aspect={1}
      />,
    );
    await fireEvent(screen.getByTestId('box'), 'layout', {
      nativeEvent: { layout: { width: 100, height: 100 } },
    });
    expect(shown()).toEqual({ uri: 'file:///thumbs/b.jpg' });
    await fireEvent(screen.getByTestId('img'), 'error');
    expect(shown()).toEqual({ uri: 'file:///photos/b.jpg' });
  });

  it('has nothing to fall back to without a fallback address', async () => {
    await render(
      <CroppedImage
        uri="file:///photos/c.jpg"
        size={{ width: null, height: null }}
        crop={null}
        aspect={1}
      />,
    );
    await fireEvent(screen.getByTestId('img'), 'error');
    expect(shown()).toEqual({ uri: 'file:///photos/c.jpg' });
  });
});
