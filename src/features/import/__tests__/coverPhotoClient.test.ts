/** @jest-environment node */
import type { StepPhotoPlanItem } from '../coverPhoto';
import { loadStepPhotos } from '../coverPhotoClient';

const mockDownload = jest.fn();
const mockDelete = jest.fn();
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    static downloadFileAsync(url: string): unknown {
      return mockDownload(url);
    }
  },
}));
jest.mock('@/features/suggestions/online/wikidataClient', () => ({ userAgent: () => 'test' }));
jest.mock('@/lib/photoFiles', () => ({
  importPhotoRow: async (uri: string, photos: number) =>
    Array.from({ length: photos }, (_, i) => ({
      path: `${uri}#${i}`,
      thumbPath: null,
      width: 220,
      height: 170,
    })),
  deletePhotoFiles: (paths: string[]) => mockDelete(paths),
}));

const attribution = {
  source: 'import' as const,
  license: null,
  licenseUrl: null,
  author: 'Site',
  sourceUrl: null,
};
const plan: StepPhotoPlanItem[] = [
  { stepId: 's1', attribution, pictures: [{ url: 'strip', photos: 3 }] },
  {
    stepId: 's2',
    attribution,
    pictures: [
      { url: 'broken', photos: 1 },
      { url: 'b', photos: 1 },
    ],
  },
];

describe('loading the step photos of an import', () => {
  beforeEach(() => {
    mockDelete.mockReset();
    mockDownload.mockReset().mockImplementation(async (url: string) => {
      if (url === 'broken') throw new Error('404');
      return { uri: url, exists: false, delete: jest.fn() };
    });
  });

  it('saves each photo of a row on its step and counts what is missing', async () => {
    const saved: Record<string, string[]> = {};
    const onLoaded = jest.fn();
    const result = await loadStepPhotos(
      plan,
      (stepId, photos) => {
        saved[stepId] = photos.map((photo) => photo.path);
        expect(photos[0]?.attribution.author).toBe('Site');
      },
      { onLoaded },
    );
    expect(saved).toEqual({ s1: ['strip#0', 'strip#1', 'strip#2'], s2: ['b#0'] });
    expect(result.failed).toBe(1);
    expect(onLoaded.mock.calls.flat().reduce((a: number, b: number) => a + b, 0)).toBe(5);
  });

  it('leaves no file behind when the user skips the rest', async () => {
    let stopped = false;
    mockDownload.mockImplementation(async (url: string) => {
      stopped = true;
      return { uri: url, exists: false, delete: jest.fn() };
    });
    const save = jest.fn();
    await loadStepPhotos(plan, save, { stopped: () => stopped });
    expect(save).not.toHaveBeenCalled();
    expect(mockDelete).toHaveBeenCalledWith(['strip#0', 'strip#1', 'strip#2']);
  });
});
