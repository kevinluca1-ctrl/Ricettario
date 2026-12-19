import { render } from '@testing-library/react-native';

import { ShareIntentBridge } from '../ShareIntentBridge';
import { takePendingShare } from '../shared';

const mockNavigate = jest.fn();
const mockReset = jest.fn();
let mockIntent: { hasShareIntent: boolean; shareIntent: object } = {
  hasShareIntent: false,
  shareIntent: {},
};

jest.mock('expo-router', () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
}));
jest.mock('expo-constants', () => ({ executionEnvironment: 'standalone' }));
jest.mock('expo-share-intent', () => ({
  useShareIntent: () => ({ ...mockIntent, resetShareIntent: mockReset }),
}));

describe('share intent bridge', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mockReset.mockReset();
    takePendingShare();
  });

  it('opens the import screen with a shared link and clears the intent', async () => {
    mockIntent = { hasShareIntent: true, shareIntent: { webUrl: 'https://example.com/r' } };
    await render(<ShareIntentBridge />);
    expect(takePendingShare()).toEqual({ kind: 'link', url: 'https://example.com/r' });
    expect(mockNavigate).toHaveBeenCalledWith('/recipe/import');
    expect(mockReset).toHaveBeenCalled();
  });

  it('ignores a share it cannot use but still clears it', async () => {
    mockIntent = {
      hasShareIntent: true,
      shareIntent: { files: [{ path: 'file:///v.mp4', mimeType: 'video/mp4' }] },
    };
    await render(<ShareIntentBridge />);
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockReset).toHaveBeenCalled();
    expect(takePendingShare()).toBeNull();
  });

  it('does nothing without a share', async () => {
    mockIntent = { hasShareIntent: false, shareIntent: {} };
    await render(<ShareIntentBridge />);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
