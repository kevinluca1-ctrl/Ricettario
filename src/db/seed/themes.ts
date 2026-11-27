// Starter list of themes: historical periods and traditions, seasons, festivals,
// occasions and dietary traditions. Ids are stable slugs.
import type { ThemeType } from '../schema/types';

export type ThemeSeed = {
  id: string;
  type: ThemeType;
  names: { de: string; en: string; it: string };
  period: string | null;
  months: number[] | null;
  placeId: string | null;
};

type Row = readonly [
  id: string,
  de: string,
  en: string,
  it: string,
  extra?: { period?: string; months?: number[]; placeId?: string },
];

const THEMES: Record<ThemeType, readonly Row[]> = {
  historical: [
    [
      'ancient_rome',
      'Antikes Rom',
      'Ancient Rome',
      'Antica Roma',
      { period: '8th c. BC - 5th c. AD' },
    ],
    ['medieval', 'Mittelalter', 'Middle Ages', 'Medioevo', { period: '5th - 15th c.' }],
    [
      'renaissance_courts',
      'Renaissance-Höfe',
      'Renaissance courts',
      'Corti rinascimentali',
      { period: '15th - 16th c.' },
    ],
    ['monastic', 'Klosterküche', 'Monastic cuisine', 'Cucina monastica'],
    [
      'arab_norman_sicily',
      'Arabisch-normannisches Sizilien',
      'Arab-Norman Sicily',
      'Sicilia arabo-normanna',
      { period: '9th - 12th c.', placeId: 'it.sicilia' },
    ],
    [
      'habsburg',
      'Habsburger Erbe',
      'Habsburg legacy',
      'Eredità asburgica',
      { period: '18th - early 20th c.' },
    ],
    ['cucina_povera', 'Arme-Leute-Küche (cucina povera)', 'Cucina povera', 'Cucina povera'],
    ['pastoral', 'Hirtenküche', 'Shepherd cuisine', 'Cucina pastorale'],
    [
      'wartime_postwar',
      'Kriegs- und Nachkriegsküche',
      'Wartime and post-war',
      'Guerra e dopoguerra',
      { period: '1914 - 1950s' },
    ],
    ['emigrant', 'Auswandererküche', 'Emigrant cuisines', "Cucine dell'emigrazione"],
    [
      'ddr',
      'DDR-Küche',
      'East German cuisine',
      'Cucina della DDR',
      { period: '1949 - 1990', placeId: 'de' },
    ],
  ],
  seasonal: [
    ['spring', 'Frühling', 'Spring', 'Primavera', { months: [3, 4, 5] }],
    ['summer', 'Sommer', 'Summer', 'Estate', { months: [6, 7, 8] }],
    ['autumn', 'Herbst', 'Autumn', 'Autunno', { months: [9, 10, 11] }],
    ['winter', 'Winter', 'Winter', 'Inverno', { months: [12, 1, 2] }],
    ['harvest', 'Erntezeit', 'Harvest time', 'Vendemmia e raccolto', { months: [8, 9, 10] }],
  ],
  festival: [
    ['advent', 'Advent', 'Advent', 'Avvento', { months: [11, 12] }],
    ['christmas', 'Weihnachten', 'Christmas', 'Natale', { months: [12] }],
    [
      'new_year',
      'Silvester und Neujahr',
      "New Year's Eve and Day",
      'Capodanno',
      { months: [12, 1] },
    ],
    ['epiphany', 'Dreikönigstag', 'Epiphany', 'Epifania', { months: [1] }],
    ['carnival', 'Karneval und Fasching', 'Carnival', 'Carnevale', { months: [1, 2, 3] }],
    ['lent', 'Fastenzeit', 'Lent', 'Quaresima', { months: [2, 3, 4] }],
    ['st_joseph', 'Josefstag', "St Joseph's Day", 'San Giuseppe', { months: [3] }],
    ['easter', 'Ostern', 'Easter', 'Pasqua', { months: [3, 4] }],
    [
      'ferragosto',
      'Ferragosto (Mariä Himmelfahrt)',
      'Ferragosto (Assumption)',
      'Ferragosto',
      { months: [8] },
    ],
    [
      'oktoberfest',
      'Oktoberfest',
      'Oktoberfest',
      'Oktoberfest',
      { months: [9, 10], placeId: 'de.bayern.muenchen' },
    ],
    [
      'harvest_festival',
      'Erntedank',
      'Harvest festival',
      'Festa del raccolto',
      { months: [9, 10] },
    ],
    [
      'all_saints',
      'Allerheiligen und Allerseelen',
      "All Saints' and All Souls'",
      'Ognissanti e Commemorazione dei defunti',
      { months: [11] },
    ],
    ['st_martin', 'Martinstag', "St Martin's Day", 'San Martino', { months: [11] }],
    ['sagra', 'Sagra (lokales Food-Fest)', 'Sagra (local food festival)', 'Sagra'],
    ['patron_saint', 'Patronatsfest', 'Patron saint festival', 'Festa patronale'],
  ],
  occasion: [
    ['wedding', 'Hochzeit', 'Wedding', 'Matrimonio'],
    ['baptism_communion', 'Taufe und Kommunion', 'Baptism and communion', 'Battesimo e comunione'],
    ['birthday', 'Geburtstag', 'Birthday', 'Compleanno'],
    ['mourning', 'Trauerfeier', 'Funeral meal', 'Consolo'],
    ['harvest_work', 'Arbeit auf dem Feld', 'Field work meals', 'Pasti per il lavoro nei campi'],
  ],
  dietary_tradition: [
    ['meatless_friday', 'Fleischloser Freitag', 'Meatless Friday', 'Venerdì di magro'],
    ['lenten_fasting', 'Fastenküche', 'Lenten fasting', 'Cucina di magro'],
    ['kosher', 'Koscher', 'Kosher', 'Kasher'],
    ['halal', 'Halal', 'Halal', 'Halal'],
  ],
};

export const THEME_SEED: readonly ThemeSeed[] = Object.entries(THEMES).flatMap(([type, rows]) =>
  rows.map(([id, de, en, it, extra]) => ({
    id,
    type: type as ThemeType,
    names: { de, en, it },
    period: extra?.period ?? null,
    months: extra?.months ?? null,
    placeId: extra?.placeId ?? null,
  })),
);
