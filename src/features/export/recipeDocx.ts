// A recipe as a Word file (.docx): a ZIP of a few XML parts, written by hand so no large library
// is needed. Pure apart from zipping. Same looks, colours and fonts as the PDF (recipeHtml.ts).
import JSZip from 'jszip';

import {
  pdfTokens,
  type PdfCover,
  type PdfStyle,
  type StepPictures,
  DEFAULT_PDF_STYLE,
} from './recipeHtml';
import { isWide } from '@/lib/photoSize';

import {
  macroLine,
  servingsFact,
  stepExtras,
  type ExportLabels,
  type RecipeExport,
} from './recipeText';

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** XML text: escaped, and without the control characters XML forbids. */
export function escapeXml(text: string): string {
  return text

    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

type Run = { text: string; bold?: boolean; color?: string; size?: number };

const run = ({ text, bold, color, size }: Run): string =>
  `<w:r><w:rPr>${bold ? '<w:b/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}${
    size ? `<w:sz w:val="${size}"/>` : ''
  }</w:rPr>${text
    .split('\n')
    .map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`)
    .join('<w:br/>')}</w:r>`;

const paragraph = (runs: readonly Run[], properties = ''): string =>
  `<w:p><w:pPr>${properties}</w:pPr>${runs.map(run).join('')}</w:p>`;

/** Width and height from the header of a JPEG; null when it is not one. */
export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const at = (index: number) => bytes[index] ?? 0;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (at(i) !== 0xff) return null;
    const marker = at(i + 1);
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    // Start of frame, every kind but the three codes that mean something else.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const height = at(i + 5) * 256 + at(i + 6);
      const width = at(i + 7) * 256 + at(i + 8);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    i += 2 + at(i + 2) * 256 + at(i + 3);
  }
  return null;
}

const EMU_PER_MM = 36_000;
const MAX_WIDTH_MM = 170;
const MAX_HEIGHT_MM = 90;
const STEP_HEIGHT_MM = 60;

/** A photo that is in the file; `id` counts through the whole document. */
type Placed = {
  size: { width: number; height: number };
  credit: string | null;
  relation: string;
  id: number;
};

function drawing({ size, relation, id }: Placed, maxHeight: number, maxWidth: number): string {
  const scale = Math.min(maxWidth / size.width, maxHeight / size.height);
  const cx = Math.round(size.width * scale * EMU_PER_MM);
  const cy = Math.round(size.height * scale * EMU_PER_MM);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Photo ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="photo${id}.jpg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relation}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

/** Photos in one paragraph: as many side by side as fit the width of the page. */
function pictures(
  photos: readonly Placed[],
  maxHeight: number,
  { keepNext = false, maxWidth = MAX_WIDTH_MM } = {},
): string {
  const runs = photos.map((photo) =>
    drawing(photo, maxHeight, isWide(photo.size) ? MAX_WIDTH_MM : maxWidth),
  );
  return `<w:p>${keepNext ? '<w:pPr><w:keepNext/></w:pPr>' : ''}${runs.join(SPACE_RUN)}</w:p>`;
}

/** A small gap between two photos in a row. */
const SPACE_RUN = '<w:r><w:t xml:space="preserve"> </w:t></w:r>';
/** Widest step photo by the number of photos of the step, so that they share a row. */
const stepWidth = (count: number) => (count > 2 ? 54 : count === 2 ? 82 : MAX_WIDTH_MM);

/** The photos of a step up to and including the one that names their credit. */
function byCredit(photos: readonly Placed[]): Placed[][] {
  const groups: Placed[][] = [[]];
  for (const photo of photos) {
    groups.at(-1)?.push(photo);
    if (photo.credit) groups.push([]);
  }
  return groups.filter((group) => group.length > 0);
}

const MUTED = '666666';

export type DocxPage = {
  recipe: RecipeExport;
  labels: ExportLabels;
  cover: PdfCover | null;
  stepPictures?: StepPictures;
};

function recipeParts(
  recipe: RecipeExport,
  labels: ExportLabels,
  style: PdfStyle,
  cover: Placed | null,
  steps: readonly (readonly Placed[])[],
  index: number,
): string {
  const tokens = pdfTokens(style);
  const accent = tokens.accent.slice(1);
  const rule = tokens.rule.slice(1);
  const heading = (text: string) =>
    paragraph(
      [{ text }],
      `<w:pStyle w:val="Heading2"/><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="2" w:color="${rule}"/></w:pBdr>`,
    );
  const quiet = (text: string, size = 20) => paragraph([{ text, color: MUTED, size }]);

  const newPage = index > 0 ? '<w:pageBreakBefore/>' : '';
  const parts: string[] = [
    ...(recipe.otherTitle
      ? [
          paragraph(
            [{ text: recipe.otherTitle.toUpperCase(), color: MUTED, size: 18 }],
            `<w:keepNext/>${newPage}`,
          ),
        ]
      : []),
    paragraph(
      [{ text: recipe.title }],
      `<w:pStyle w:val="Title"/>${recipe.otherTitle ? '' : newPage}`,
    ),
    quiet(
      [
        servingsFact(recipe, labels),
        recipe.totalMin ? labels.minutes(recipe.totalMin) : null,
        labels.difficulty,
        labels.spice,
        recipe.origin,
      ]
        .filter(Boolean)
        .join(' · '),
      22,
    ),
  ];
  if (recipe.alsoKnownAs.length > 0) {
    parts.push(quiet(`${labels.alsoKnownAs}: ${recipe.alsoKnownAs.join(', ')}`));
  }
  if (recipe.diets.length > 0) parts.push(quiet(recipe.diets.join(' · ')));
  if (recipe.macros) parts.push(quiet(macroLine(recipe.macros, labels)));
  if (cover) {
    parts.push(pictures([cover], MAX_HEIGHT_MM, { keepNext: !!cover.credit }));
    if (cover.credit) parts.push(quiet(cover.credit, 16));
  }

  parts.push(heading(labels.ingredients));
  let group: string | null = null;
  for (const line of recipe.lines) {
    if (line.groupLabel && line.groupLabel !== group) {
      parts.push(
        paragraph([{ text: line.groupLabel, bold: true, color: accent }], '<w:keepNext/>'),
      );
    }
    group = line.groupLabel;
    parts.push(
      paragraph(
        [
          ...(line.amount ? [{ text: `${line.amount} `, bold: true }] : []),
          { text: line.name },
          ...(line.notes.length > 0 ? [{ text: `, ${line.notes.join(', ')}`, color: MUTED }] : []),
        ],
        '<w:spacing w:after="40"/>',
      ),
    );
  }
  if (recipe.steps.length > 0) {
    parts.push(heading(labels.method));
    recipe.steps.forEach((step, index) => {
      const extras = stepExtras(step, labels);
      parts.push(
        paragraph(
          [
            { text: `${index + 1}. `, bold: true, color: accent },
            { text: step.text },
            ...(extras.length > 0 ? [{ text: ` (${extras.join(', ')})`, color: MUTED }] : []),
          ],
          `${steps[index]?.length ? '<w:keepNext/>' : ''}<w:ind w:left="360" w:hanging="360"/>`,
        ),
      );
      const photos = steps[index] ?? [];
      for (const group of byCredit(photos)) {
        const credit = group.at(-1)?.credit;
        const maxWidth = stepWidth(photos.length);
        parts.push(pictures(group, STEP_HEIGHT_MM, { keepNext: !!credit, maxWidth }));
        if (credit) parts.push(quiet(credit, 16));
      }
    });
  }
  if (recipe.tip) {
    parts.push(
      paragraph(
        [{ text: `${labels.tip}: `, bold: true }, { text: recipe.tip }],
        `<w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="${accent}"/></w:pBdr><w:spacing w:before="240"/>`,
      ),
    );
  }
  if (recipe.goodToKnow) {
    parts.push(
      paragraph(
        [{ text: `${labels.goodToKnow}: `, bold: true }, { text: recipe.goodToKnow }],
        '<w:spacing w:before="240"/>',
      ),
    );
  }
  parts.push(
    quiet(
      [recipe.source ? `${labels.source}: ${recipe.source}` : null, labels.createdWith]
        .filter(Boolean)
        .join(' · '),
      16,
    ),
  );
  return parts.join('');
}

function wrapDocument(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

function stylesXml(style: PdfStyle): string {
  const { accent, font } = pdfTokens(style);
  const face = font === 'serif' ? 'Georgia' : 'Arial';
  const color = accent.slice(1);
  const named = (id: string, name: string, size: number) =>
    `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:b/><w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${face}" w:hAnsi="${face}" w:cs="${face}"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${named('Title', 'Title', 48)}${named('Heading2', 'heading 2', 26)}</w:styles>`;
}

const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export function recipeToDocx(
  recipe: RecipeExport,
  labels: ExportLabels,
  style: PdfStyle = DEFAULT_PDF_STYLE,
  cover: PdfCover | null = null,
  stepPictures: StepPictures = [],
): Promise<Uint8Array> {
  return recipesToDocx([{ recipe, labels, cover, stepPictures }], style);
}

/** One Word file with each recipe on a page of its own. */
export async function recipesToDocx(
  pages: readonly DocxPage[],
  style: PdfStyle = DEFAULT_PDF_STYLE,
): Promise<Uint8Array> {
  const zip = new JSZip();
  const bodies: string[] = [];
  const pictures: string[] = [];
  let count = 0;
  /** Puts a JPEG into the file; null when it is not one. */
  const place = async (photo: PdfCover | null, name: string): Promise<Placed | null> => {
    const base64 = photo?.dataUri.split(',')[1];
    if (!photo || !base64) return null;
    const path = `word/media/${name}.jpg`;
    zip.file(path, base64, { base64: true });
    const size = jpegSize((await zip.file(path)?.async('uint8array')) ?? new Uint8Array());
    if (!size) {
      zip.remove(path);
      return null;
    }
    const relation = `rId_${name}`;
    pictures.push(
      `<Relationship Id="${relation}" Type="${OFFICE}/image" Target="media/${name}.jpg"/>`,
    );
    count += 1;
    return { size, credit: photo.credit, relation, id: count };
  };
  for (const [index, { recipe, labels, cover, stepPictures = [] }] of pages.entries()) {
    const placedCover = await place(cover, `cover${index}`);
    const steps: Placed[][] = [];
    for (const [step, photos] of stepPictures.entries()) {
      const placed: Placed[] = [];
      for (const [number, photo] of photos.entries()) {
        const one = await place(photo, `step${index}_${step}_${number}`);
        if (one) placed.push(one);
      }
      steps.push(placed);
    }
    bodies.push(recipeParts(recipe, labels, style, placedCover, steps, index));
  }
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${RELS}"><Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="${RELS}"><Relationship Id="rIdStyles" Type="${OFFICE}/styles" Target="styles.xml"/>${pictures.join('')}</Relationships>`,
  );
  zip.file('word/styles.xml', stylesXml(style));
  zip.file('word/document.xml', wrapDocument(bodies.join('')));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
