// Writes src/lib/countryNames.ts: every country with its name in the app's languages, taken from
// the Unicode names Node ships. The phone's JavaScript engine has no Intl.DisplayNames.
// Run by hand after adding a language: node scripts/build-countries.mjs
import { writeFileSync } from 'node:fs';

const LANGUAGES = ['de', 'en', 'it'];
// Not countries (unions, test and outlying codes) or no longer in use.
const SKIP = new Set(
  'AC AN BU CP CQ CS CT DD DG DY EA EU EZ FQ FX HV IC JT MI NH NQ NT PC PU PZ QO RH SU TA TP UK UN VD WK XA XB YD YU ZR ZZ AQ BV HM TF UM IO GS'.split(
    ' ',
  ),
);
const names = LANGUAGES.map(
  (l) => new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }),
);
const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const rows = letters
  .flatMap((a) => letters.map((b) => a + b))
  .filter((code) => !SKIP.has(code) && names[1].of(code))
  .map((code) => `  ${code}: ${JSON.stringify(names.map((n) => n.of(code)))},`);
writeFileSync(
  new URL('../src/lib/countryNames.ts', import.meta.url),
  `// Made by scripts/build-countries.mjs, do not edit. ISO 3166-1 code: [${LANGUAGES.join(', ')}].
export const COUNTRY_NAMES: Readonly<Record<string, readonly [string, string, string]>> = {
${rows.join('\n')}
};
`,
);
console.log(rows.length);
