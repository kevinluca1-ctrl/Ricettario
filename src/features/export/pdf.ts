import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import type { RecipeDetail } from '@/db/repositories/recipes';
import { photoCredit } from '@/features/photos/credit';
import { resolvePhotoUri } from '@/lib/photoFiles';

import { DOCX_MIME } from './recipeDocx';
import type { PdfCover } from './recipeHtml';

/** The cover photo (first in order) as a data URI, with its credit; null when there is none. */
export async function coverFor(detail: RecipeDetail): Promise<PdfCover | null> {
  const photo = detail.photos[0];
  if (!photo) return null;
  try {
    const data = await new File(resolvePhotoUri(photo.uriLocal)).base64();
    const credit = photoCredit(photo);
    return { dataUri: `data:image/jpeg;base64,${data}`, credit: credit?.credit ?? null };
  } catch {
    return null;
  }
}

/** Renders the page to a PDF file and returns its path. */
export async function renderPdf(html: string): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html });
  return uri;
}

export async function sharePdf(uri: string, title: string): Promise<void> {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title });
  }
}

/** Writes the Word file under the recipe's name and opens the share sheet. */
export async function shareDocx(bytes: Uint8Array, title: string): Promise<void> {
  const name =
    title
      .replace(/[^\p{L}\p{N} _-]/gu, '')
      .trim()
      .slice(0, 60) || 'recipe';
  const file = new File(Paths.cache, `${name}.docx`);
  if (file.exists) file.delete();
  await file.write(bytes);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: DOCX_MIME, dialogTitle: title });
  }
}
