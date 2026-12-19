/** @jest-environment node */
import { MAX_FILE_CHARS } from '../ai/extract';
import { documentKind, fitsSizeLimit } from '../filePrep';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('@/lib/photoFiles', () => ({ resolvePhotoUri: (path: string) => path }));

describe('choosing a document', () => {
  it('knows PDF and Word (docx) by mime type or name, and nothing else', () => {
    expect(documentKind('Rezept.PDF')).toBe('pdf');
    expect(documentKind('x', 'application/pdf')).toBe('pdf');
    expect(documentKind('oma.docx')).toBe('docx');
    expect(documentKind('oma.doc')).toBeNull();
    expect(documentKind('foto.jpg', 'image/jpeg')).toBeNull();
  });

  it('turns bytes into base64 length for the size cap', () => {
    const limitBytes = Math.floor((MAX_FILE_CHARS * 3) / 4);
    expect(fitsSizeLimit(limitBytes)).toBe(true);
    expect(fitsSizeLimit(limitBytes + 10)).toBe(false);
  });
});
