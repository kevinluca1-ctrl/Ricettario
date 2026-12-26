/** @jest-environment node */
import { classifyShare, onPendingShare, setPendingShare, takePendingShare } from '../shared';

describe('share into the app (F60)', () => {
  it('takes a shared link, from the link field or from text around it', () => {
    expect(classifyShare({ webUrl: 'https://eatsmarter.de/rezepte/x' })).toEqual({
      kind: 'link',
      url: 'https://eatsmarter.de/rezepte/x',
    });
    expect(
      classifyShare({ text: 'Schau mal: https://www.chefkoch.de/rezepte/1/a.html lecker!' }),
    ).toEqual({ kind: 'link', url: 'https://www.chefkoch.de/rezepte/1/a.html' });
  });

  it('keeps shared text that is long enough to be a recipe and drops the rest', () => {
    const text = 'Pancakes: 200 g Mehl, 2 Eier, Milch. Alles verrühren und braten.';
    expect(classifyShare({ text })).toEqual({ kind: 'text', text });
    expect(classifyShare({ text: 'hi' })).toBeNull();
    expect(classifyShare({ text: '   ' })).toBeNull();
    expect(classifyShare(null)).toBeNull();
  });

  it('recognises a PDF or Word file by type or name, and photos in order', () => {
    expect(
      classifyShare({
        files: [{ path: 'file:///a.pdf', fileName: 'Oma.pdf', mimeType: 'application/pdf' }],
      }),
    ).toEqual({
      kind: 'document',
      path: 'file:///a.pdf',
      name: 'Oma.pdf',
      mimeType: 'application/pdf',
    });
    expect(
      classifyShare({ files: [{ path: 'file:///b.docx', fileName: 'b.docx' }] }),
    ).toMatchObject({
      kind: 'document',
      name: 'b.docx',
    });
    expect(
      classifyShare({
        files: [
          { path: 'file:///1.jpg', mimeType: 'image/jpeg' },
          { path: 'file:///2', mimeType: 'image/png' },
        ],
      }),
    ).toEqual({ kind: 'photos', paths: ['file:///1.jpg', 'file:///2'] });
  });

  it('caps photos at the page limit and ignores files it cannot read', () => {
    const files = Array.from({ length: 12 }, (_, i) => ({
      path: `file:///${i}.jpg`,
      mimeType: 'image/jpeg',
    }));
    const item = classifyShare({ files });
    expect(item?.kind === 'photos' && item.paths).toHaveLength(10);
    expect(classifyShare({ files: [{ path: 'file:///v.mp4', mimeType: 'video/mp4' }] })).toBeNull();
  });

  it('prefers a file over text, and a link over plain text', () => {
    expect(
      classifyShare({
        text: 'https://example.com/r',
        files: [{ path: 'file:///a.pdf', mimeType: 'application/pdf' }],
      })?.kind,
    ).toBe('document');
    expect(
      classifyShare({ text: 'https://example.com/r und noch viel Text hier drum' })?.kind,
    ).toBe('link');
  });

  it('hands a share over once and tells an open screen', () => {
    const heard = jest.fn();
    const off = onPendingShare(heard);
    setPendingShare({ kind: 'link', url: 'https://example.com/r' });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(takePendingShare()).toEqual({ kind: 'link', url: 'https://example.com/r' });
    expect(takePendingShare()).toBeNull();
    off();
    setPendingShare({ kind: 'link', url: 'https://example.com/s' });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
