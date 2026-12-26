// A recipe as a printable page (PDF through the system print service). Pure: it returns an
// HTML string with all styles inline, three themes, and a colour and font the user may
// change. Text is escaped; the cover photo comes in as a data URI.
import {
  macroLine,
  servingsFact,
  stepExtras,
  type ExportLabels,
  type RecipeExport,
} from './recipeText';

export const PDF_THEMES = ['classic', 'modern', 'rustic'] as const;
export type PdfTheme = (typeof PDF_THEMES)[number];
export type PdfFont = 'serif' | 'sans';
/** A4 to print, or narrow pages with large text to read on a phone without zooming. */
export const PDF_LAYOUTS = ['print', 'phone'] as const;
export type PdfLayout = (typeof PDF_LAYOUTS)[number];

/** Page size in points, for the print service. */
export const PAGE_SIZE: Record<PdfLayout, { width: number; height: number }> = {
  print: { width: 595, height: 842 },
  phone: { width: 360, height: 720 },
};

export type PdfStyle = {
  theme: PdfTheme;
  /** CSS colour, #rrggbb; null keeps the theme's own. */
  accent: string | null;
  /** null keeps the theme's own. */
  font: PdfFont | null;
  layout: PdfLayout;
};

type Tokens = { accent: string; font: PdfFont; paper: string; rule: string };

const TOKENS: Record<PdfTheme, Tokens> = {
  classic: { accent: '#8a3b12', font: 'serif', paper: '#ffffff', rule: '#d9cfc4' },
  modern: { accent: '#0b6e6e', font: 'sans', paper: '#ffffff', rule: '#d5dede' },
  rustic: { accent: '#a4452c', font: 'serif', paper: '#fbf6ee', rule: '#e3d3bd' },
};

const FONT_STACK: Record<PdfFont, string> = {
  serif: "Georgia, 'Times New Roman', serif",
  sans: "'Helvetica Neue', Arial, sans-serif",
};

export const DEFAULT_PDF_STYLE: PdfStyle = {
  theme: 'classic',
  accent: null,
  font: null,
  layout: 'print',
};

export const isHexColor = (value: string): boolean => /^#[0-9a-fA-F]{6}$/.test(value);

/** Colour, font and paper of a look after the user's changes; a bad colour is ignored. */
export function pdfTokens(style: PdfStyle): Tokens {
  const base = TOKENS[style.theme];
  return {
    ...base,
    accent: style.accent && isHexColor(style.accent) ? style.accent : base.accent,
    font: style.font ?? base.font,
  };
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type PdfCover = {
  dataUri: string;
  credit: string | null;
  /** Much wider than high: takes the full width of the page. */
  wide?: boolean;
};
/** The photos of each step, in the order of the steps. */
export type StepPictures = readonly (readonly PdfCover[])[];

const PRINT_CSS = `
ul { column-count: 2; column-gap: 18pt; }
.cover img { max-height: 90mm; }
.steps figure { display: inline-block; vertical-align: top; max-width: 48%; margin: 6pt 6pt 0 0; }
.steps .row3 figure { max-width: 31%; }
.steps figure.wide { max-width: 100%; }
.steps img { max-height: 45mm; }`;

const PHONE_CSS = `
body { font-size: 14pt; }
h1 { font-size: 23pt; line-height: 1.2; }
h2 { font-size: 17pt; }
.facts { font-size: 13pt; } .aka, .macros { font-size: 12pt; }
figcaption, footer { font-size: 10pt; }
ul li { margin-bottom: 6pt; } ol li { margin-bottom: 12pt; }
.cover img { max-height: 240pt; }
.steps figure { margin: 8pt 0 0; }
.steps img { max-height: 190pt; }`;

/** Several recipes as one page after another, each made by `recipeToHtml` with the same style. */
export function joinPages(pages: readonly string[]): string {
  const [first = ''] = pages;
  const bodyOf = (page: string) =>
    page.slice(page.indexOf('<body>') + 6, page.lastIndexOf('</body>'));
  const head = first.slice(0, first.indexOf('<body>') + 6);
  const sections = pages.map(
    (page, index) =>
      `<section${index > 0 ? ' style="break-before: page; page-break-before: always;"' : ''}>${bodyOf(page)}</section>`,
  );
  return `${head}${sections.join('')}</body></html>`;
}

const figure = (picture: PdfCover, attributes = ''): string =>
  `<figure${attributes}><img src="${picture.dataUri}" alt="" />${
    picture.credit ? `<figcaption>${escapeHtml(picture.credit)}</figcaption>` : ''
  }</figure>`;

export function recipeToHtml(
  recipe: RecipeExport,
  labels: ExportLabels,
  style: PdfStyle = DEFAULT_PDF_STYLE,
  cover: PdfCover | null = null,
  stepPictures: StepPictures = [],
): string {
  const phone = style.layout === 'phone';
  const base = pdfTokens(style);
  const accent = base.accent;
  const font = FONT_STACK[base.font];
  const e = escapeHtml;

  const facts = [
    servingsFact(recipe, labels),
    recipe.totalMin ? labels.minutes(recipe.totalMin) : null,
    labels.difficulty,
    labels.spice,
    recipe.origin,
  ].filter((part): part is string => !!part);

  const macros = recipe.macros
    ? `<p class="macros">${e(macroLine(recipe.macros, labels))}</p>`
    : '';

  let group: string | null = null;
  const lines = recipe.lines
    .map((line) => {
      const heading =
        line.groupLabel && line.groupLabel !== group
          ? `<li class="group">${e(line.groupLabel)}</li>`
          : '';
      group = line.groupLabel;
      const note =
        line.notes.length > 0 ? `<span class="note">, ${e(line.notes.join(', '))}</span>` : '';
      const amount = line.amount ? `<span class="amount">${e(line.amount)}</span> ` : '';
      return `${heading}<li>${amount}${e(line.name)}${note}</li>`;
    })
    .join('');

  const steps = recipe.steps.map((step, index) => {
    const extras = stepExtras(step, labels);
    const tail = extras.length > 0 ? ` <span class="note">(${e(extras.join(', '))})</span>` : '';
    const photos = stepPictures[index] ?? [];
    const pictures = photos
      .map((picture) => figure(picture, picture.wide ? ' class="wide"' : ''))
      .join('');
    // A block of its own: next to the text, a picture would cover the last line.
    const block = pictures
      ? `<div${photos.length > 2 ? ' class="row3"' : ''}>${pictures}</div>`
      : '';
    return `<li>${e(step.text)}${tail}${block}</li>`;
  });
  // The heading and the first step stay together, so no page ends with a bare heading.
  const [firstStep, ...otherSteps] = steps;
  const method = firstStep
    ? `<div class="keep"><h2>${e(labels.method)}</h2><ol class="steps">${firstStep}</ol></div>${
        otherSteps.length > 0 ? `<ol class="steps" start="2">${otherSteps.join('')}</ol>` : ''
      }`
    : '';

  const photo = cover ? figure(cover, ' class="cover"') : '';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<style>
@page { margin: ${phone ? '16pt' : '18mm'}; }
body { font-family: ${font}; color: #222; background: ${phone ? base.paper : '#ffffff'}; line-height: 1.45; font-size: 11pt; margin: 0; }
h1 { color: ${accent}; font-size: 24pt; margin: 0 0 4pt; }
h2 { color: ${accent}; font-size: 13pt; border-bottom: 1.5pt solid ${base.rule}; padding-bottom: 2pt; margin: 18pt 0 8pt; }
.facts { color: #555; margin: 0 0 8pt; }
.aka, .macros { color: #555; margin: 2pt 0; font-size: 10pt; }
figure { margin: 10pt 0; } img { border-radius: 4pt; max-width: 100%; }
.cover img { width: 100%; object-fit: cover; }
.steps li { break-inside: avoid-page; } figure, .tip, .keep { break-inside: avoid; } h2 { break-after: avoid; }
.over { color: #555; text-transform: uppercase; letter-spacing: 0.06em; font-size: 9pt; margin: 0; }
figcaption { font-size: 8pt; color: #777; margin-top: 2pt; }
ul { list-style: none; padding: 0; margin: 0; }
ul li { break-inside: avoid; margin: 0 0 3pt; }
li.group { font-weight: bold; color: ${accent}; margin-top: 6pt; }
.amount { font-weight: bold; }
.note { color: #666; }
ol { padding-left: 18pt; margin: 0; } ol li { margin: 0 0 6pt; padding-left: 2pt; }
.tip { background: ${base.rule}55; border-left: 3pt solid ${accent}; padding: 6pt 8pt; margin-top: 14pt; }
footer { margin-top: 20pt; font-size: 8pt; color: #888; }${phone ? PHONE_CSS : PRINT_CSS}
</style></head>
<body>
${recipe.otherTitle ? `<p class="over">${e(recipe.otherTitle)}</p>` : ''}
<h1>${e(recipe.title)}</h1>
<p class="facts">${e(facts.join(' · '))}</p>
${recipe.author ? `<p class="aka">${e(labels.sharedBy(recipe.author))}</p>` : ''}
${recipe.alsoKnownAs.length > 0 ? `<p class="aka">${e(labels.alsoKnownAs)}: ${e(recipe.alsoKnownAs.join(', '))}</p>` : ''}
${recipe.diets.length > 0 ? `<p class="macros">${e(recipe.diets.join(' · '))}</p>` : ''}
${macros}
${photo}
<h2>${e(labels.ingredients)}</h2>
<ul>${lines}</ul>
${method}
${recipe.tip ? `<div class="tip"><strong>${e(labels.tip)}:</strong> ${e(recipe.tip)}</div>` : ''}
${recipe.goodToKnow ? `<div class="tip"><strong>${e(labels.goodToKnow)}:</strong> ${e(recipe.goodToKnow)}</div>` : ''}
<footer>${recipe.source ? `${e(labels.source)}: ${e(recipe.source)} · ` : ''}${e(labels.createdWith)}</footer>
</body></html>`;
}
