// A recipe as a printable page (PDF through the system print service). Pure: it returns an
// HTML string with all styles inline, three themes, and a colour and font the user may
// change. Text is escaped; the cover photo comes in as a data URI.
import { macroLine, stepExtras, type ExportLabels, type RecipeExport } from './recipeText';

export const PDF_THEMES = ['classic', 'modern', 'rustic'] as const;
export type PdfTheme = (typeof PDF_THEMES)[number];
export type PdfFont = 'serif' | 'sans';

export type PdfStyle = {
  theme: PdfTheme;
  /** CSS colour, #rrggbb; null keeps the theme's own. */
  accent: string | null;
  /** null keeps the theme's own. */
  font: PdfFont | null;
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

export const DEFAULT_PDF_STYLE: PdfStyle = { theme: 'classic', accent: null, font: null };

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

export type PdfCover = { dataUri: string; credit: string | null };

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

export function recipeToHtml(
  recipe: RecipeExport,
  labels: ExportLabels,
  style: PdfStyle = DEFAULT_PDF_STYLE,
  cover: PdfCover | null = null,
): string {
  const base = pdfTokens(style);
  const accent = base.accent;
  const font = FONT_STACK[base.font];
  const e = escapeHtml;

  const facts = [
    labels.servings(recipe.servings),
    recipe.totalMin ? labels.minutes(recipe.totalMin) : null,
    labels.difficulty,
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

  const steps = recipe.steps
    .map((step) => {
      const extras = stepExtras(step, labels);
      const tail = extras.length > 0 ? ` <span class="note">(${e(extras.join(', '))})</span>` : '';
      return `<li>${e(step.text)}${tail}</li>`;
    })
    .join('');

  const photo = cover
    ? `<figure><img src="${cover.dataUri}" alt="" />${cover.credit ? `<figcaption>${e(cover.credit)}</figcaption>` : ''}</figure>`
    : '';

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" />
<style>
@page { margin: 18mm; }
body { font-family: ${font}; color: #222; background: ${base.paper}; line-height: 1.45; font-size: 11pt; margin: 0; }
h1 { color: ${accent}; font-size: 24pt; margin: 0 0 4pt; }
h2 { color: ${accent}; font-size: 13pt; border-bottom: 1.5pt solid ${base.rule}; padding-bottom: 2pt; margin: 18pt 0 8pt; }
.facts { color: #555; margin: 0 0 8pt; }
.aka, .macros { color: #555; margin: 2pt 0; font-size: 10pt; }
figure { margin: 10pt 0; } img { width: 100%; max-height: 90mm; object-fit: cover; border-radius: 4pt; }
figcaption { font-size: 8pt; color: #777; margin-top: 2pt; }
ul { list-style: none; padding: 0; margin: 0; column-count: 2; column-gap: 18pt; }
ul li { break-inside: avoid; margin: 0 0 3pt; }
li.group { font-weight: bold; color: ${accent}; margin-top: 6pt; }
.amount { font-weight: bold; }
.note { color: #666; }
ol { padding-left: 18pt; margin: 0; } ol li { margin: 0 0 6pt; padding-left: 2pt; }
.tip { background: ${base.rule}55; border-left: 3pt solid ${accent}; padding: 6pt 8pt; margin-top: 14pt; }
footer { margin-top: 20pt; font-size: 8pt; color: #888; }
</style></head>
<body>
<h1>${e(recipe.title)}</h1>
<p class="facts">${e(facts.join(' · '))}</p>
${recipe.author ? `<p class="aka">${e(labels.sharedBy(recipe.author))}</p>` : ''}
${recipe.alsoKnownAs.length > 0 ? `<p class="aka">${e(labels.alsoKnownAs)}: ${e(recipe.alsoKnownAs.join(', '))}</p>` : ''}
${recipe.diets.length > 0 ? `<p class="macros">${e(recipe.diets.join(' · '))}</p>` : ''}
${macros}
${photo}
<h2>${e(labels.ingredients)}</h2>
<ul>${lines}</ul>
${steps ? `<h2>${e(labels.method)}</h2><ol>${steps}</ol>` : ''}
${recipe.tip ? `<div class="tip"><strong>${e(labels.tip)}:</strong> ${e(recipe.tip)}</div>` : ''}
${recipe.goodToKnow ? `<div class="tip"><strong>${e(labels.goodToKnow)}:</strong> ${e(recipe.goodToKnow)}</div>` : ''}
<footer>${recipe.source ? `${e(labels.source)}: ${e(recipe.source)} · ` : ''}${e(labels.createdWith)}</footer>
</body></html>`;
}
