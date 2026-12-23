import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

import type { RecipeDetail } from '@/db/repositories/recipes';
import { photoCredit } from '@/features/photos/credit';
import { photoAsBase64, resolvePhotoUri } from '@/lib/photoFiles';
import { isWide } from '@/lib/photoSize';

import { DOCX_MIME } from './recipeDocx';
import { PAGE_SIZE, type PdfCover, type PdfLayout, type StepPictures } from './recipeHtml';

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

/**
 * The photos of every step, small enough for a page. A file that is gone is left out. An image
 * made by AI always says so (ADR-0011).
 */
export async function stepPicturesFor(
  detail: RecipeDetail,
  aiLabel: string,
): Promise<StepPictures> {
  const steps: PdfCover[][] = [];
  // One after the other: many large photos at once could use up the memory of the phone.
  for (const step of detail.steps) {
    const pictures: PdfCover[] = [];
    for (const photo of step.photos) {
      try {
        const data = await photoAsBase64(photo.uriLocal, photo);
        const credit =
          photo.source === 'ai_illustration' ? aiLabel : (photoCredit(photo)?.credit ?? null);
        // The same credit under every photo of a step is said once, under the last.
        const before = pictures.at(-1);
        if (before && before.credit === credit) before.credit = null;
        pictures.push({
          dataUri: `data:image/jpeg;base64,${data}`,
          credit,
          wide: isWide(photo),
        });
      } catch {
        // The recipe is still worth sharing without this one.
      }
    }
    steps.push(pictures);
  }
  return steps;
}

/** Renders the page to a PDF file and returns its path. */
export async function renderPdf(html: string, layout: PdfLayout): Promise<string> {
  const { uri } = await Print.printToFileAsync({ html, ...PAGE_SIZE[layout] });
  return uri;
}

async function openShareSheet(file: File, mimeType: string, title: string) {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: title });
  }
}

/** Gives the rendered PDF its name (print services make up a random one) and shares it. */
export async function sharePdf(uri: string, fileName: string, title: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  await new File(uri).move(file);
  await openShareSheet(file, 'application/pdf', title);
}

/** Writes the Word file and opens the share sheet. */
export async function shareDocx(bytes: Uint8Array, fileName: string, title: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  await file.write(bytes);
  await openShareSheet(file, DOCX_MIME, title);
}
