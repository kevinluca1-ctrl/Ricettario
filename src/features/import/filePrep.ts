import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

import { resolvePhotoUri } from '@/lib/photoFiles';

import { MAX_FILE_CHARS, type ExtractFile } from './ai/extract';

export type PickedDocument = { name: string; file: Extract<ExtractFile, { kind: 'pdf' | 'docx' }> };
export type DocumentError = 'unsupported' | 'too_large' | 'unreadable';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** PDF or Word (docx) by mime type or file name; anything else, including old .doc, is null. */
export function documentKind(name: string, mimeType?: string | null): 'pdf' | 'docx' | null {
  const lower = name.toLowerCase();
  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (mimeType === DOCX_MIME || lower.endsWith('.docx')) return 'docx';
  return null;
}

/** Whether a file of this many bytes stays under the size cap once it is base64 text. */
export function fitsSizeLimit(bytes: number): boolean {
  return Math.ceil((bytes * 4) / 3) <= MAX_FILE_CHARS;
}

/** A stored scan as an image file for the AI reader (stored photos are shrunk JPEGs). */
export async function scanToFile(path: string): Promise<ExtractFile> {
  const data = await new File(resolvePhotoUri(path)).base64();
  return { kind: 'image', mediaType: 'image/jpeg', data };
}

/** Reads a PDF or Word file the app was given (picked or shared) for the AI reader. */
export async function documentFromFile(
  uri: string,
  name: string,
  mimeType?: string | null,
  size?: number,
): Promise<PickedDocument | { error: DocumentError }> {
  const kind = documentKind(name, mimeType);
  if (!kind) return { error: 'unsupported' };
  if (size !== undefined && !fitsSizeLimit(size)) return { error: 'too_large' };
  try {
    const data = await new File(uri).base64();
    if (data.length > MAX_FILE_CHARS) return { error: 'too_large' };
    return { name, file: { kind, data } };
  } catch {
    return { error: 'unreadable' };
  }
}

/** Lets the user pick a PDF or Word file; null when they cancel. */
export async function pickDocument(): Promise<PickedDocument | { error: DocumentError } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', DOCX_MIME],
    copyToCacheDirectory: false,
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  return documentFromFile(asset.uri, asset.name, asset.mimeType, asset.size);
}
