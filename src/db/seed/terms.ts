// Term library seed: cuisines, courses and tags. Row: [slug, de, en, it].
// Ids are `<kind>.<slug>` and stable: recipes and backups point to them.
// The list order is the display order in pickers.
import type { ApplianceGroup, TagGroup, TermKind } from '../schema/types';
import { THEME_SEED } from './themes';

type Row = readonly [slug: string, de: string, en: string, it: string];

export type TermSeed = {
  id: string;
  kind: TermKind;
  group: TagGroup | ApplianceGroup | null;
  names: { de: string; en: string; it: string };
  sortOrder: number;
};

const COURSES: readonly Row[] = [
  ['starter', 'Vorspeise', 'Starter', 'Antipasto'],
  ['soup', 'Suppe', 'Soup', 'Zuppa'],
  ['first_course', 'Erster Gang (Pasta, Risotto)', 'First course (pasta, risotto)', 'Primo'],
  ['main_course', 'Hauptgericht', 'Main course', 'Secondo'],
  ['side_dish', 'Beilage', 'Side dish', 'Contorno'],
  ['salad', 'Salat', 'Salad', 'Insalata'],
  ['one_dish_meal', 'Eintopf und Hauptmahlzeit in einem', 'One-dish meal', 'Piatto unico'],
  ['dessert', 'Dessert', 'Dessert', 'Dolce al cucchiaio'],
  ['cake_pastry', 'Kuchen und Gebäck', 'Cakes and pastries', 'Torte e pasticceria'],
  ['cookies', 'Plätzchen und Kekse', 'Cookies', 'Biscotti'],
  ['bread', 'Brot und Brötchen', 'Bread and rolls', 'Pane e panini'],
  [
    'pizza_savory_bakes',
    'Pizza und herzhaftes Gebäck',
    'Pizza and savory bakes',
    'Pizze e lievitati salati',
  ],
  ['breakfast', 'Frühstück', 'Breakfast', 'Colazione'],
  ['snack', 'Snack und Fingerfood', 'Snack and finger food', 'Spuntino e finger food'],
  ['sauce', 'Soße, Dip und Dressing', 'Sauce, dip and dressing', 'Salsa, intingolo e condimento'],
  ['preserve', 'Eingemachtes', 'Preserves', 'Conserve'],
  ['drink', 'Getränk', 'Drink', 'Bevanda'],
];

const CUISINES: readonly Row[] = [
  ['italian', 'Italienisch', 'Italian', 'Italiana'],
  ['german', 'Deutsch', 'German', 'Tedesca'],
  ['austrian', 'Österreichisch', 'Austrian', 'Austriaca'],
  ['swiss', 'Schweizerisch', 'Swiss', 'Svizzera'],
  ['french', 'Französisch', 'French', 'Francese'],
  ['spanish', 'Spanisch', 'Spanish', 'Spagnola'],
  ['portuguese', 'Portugiesisch', 'Portuguese', 'Portoghese'],
  ['greek', 'Griechisch', 'Greek', 'Greca'],
  ['turkish', 'Türkisch', 'Turkish', 'Turca'],
  ['balkan', 'Balkanküche', 'Balkan', 'Balcanica'],
  [
    'eastern_european',
    'Osteuropäisch (mit Kaukasus)',
    'Eastern European (with the Caucasus)',
    "Dell'Europa orientale (con Caucaso)",
  ],
  ['scandinavian', 'Skandinavisch', 'Scandinavian', 'Scandinava'],
  ['british_irish', 'Britisch und irisch', 'British and Irish', 'Britannica e irlandese'],
  ['middle_eastern', 'Nahöstlich', 'Middle Eastern', 'Mediorientale'],
  [
    'persian',
    'Persisch (mit Zentralasien)',
    'Persian (with Central Asia)',
    'Persiana (con Asia centrale)',
  ],
  ['north_african', 'Nordafrikanisch', 'North African', 'Nordafricana'],
  ['african', 'Afrikanisch', 'African', 'Africana'],
  [
    'indian',
    'Indisch (mit Südasien)',
    'Indian (with South Asia)',
    'Indiana (con Asia meridionale)',
  ],
  ['chinese', 'Chinesisch', 'Chinese', 'Cinese'],
  ['japanese', 'Japanisch', 'Japanese', 'Giapponese'],
  ['korean', 'Koreanisch', 'Korean', 'Coreana'],
  ['thai', 'Thailändisch', 'Thai', 'Thailandese'],
  ['vietnamese', 'Vietnamesisch', 'Vietnamese', 'Vietnamita'],
  ['southeast_asian', 'Südostasiatisch', 'Southeast Asian', 'Del Sud-est asiatico'],
  ['american', 'Amerikanisch', 'American', 'Americana'],
  ['mexican', 'Mexikanisch', 'Mexican', 'Messicana'],
  ['latin_american', 'Lateinamerikanisch', 'Latin American', 'Latinoamericana'],
  ['caribbean', 'Karibisch', 'Caribbean', 'Caraibica'],
  ['mediterranean', 'Mediterran', 'Mediterranean', 'Mediterranea'],
  ['jewish', 'Jüdisch', 'Jewish', 'Ebraica'],
  ['international', 'International', 'International', 'Internazionale'],
  ['fusion', 'Fusion', 'Fusion', 'Fusion'],
];

/** A theme of the first versions, which is a tag today: same names, same slug. */
function theme(id: string): Row {
  const names = THEME_SEED.find((row) => row.id === id)?.names;
  if (!names) throw new Error(`No theme ${id}`);
  return [id, names.de, names.en, names.it];
}

/** One library in eight groups. What was merged or renamed on the way: `oldTags.ts`. */
const TAGS: Record<TagGroup, readonly Row[]> = {
  effort: [
    ['under_30_min', 'Unter 30 Minuten', 'Under 30 minutes', 'In meno di 30 minuti'],
    ['easy_weeknight', 'Feierabendküche', 'Easy weeknight', 'Cena veloce infrasettimanale'],
    ['make_ahead', 'Gut vorzubereiten', 'Make ahead', 'Si prepara in anticipo'],
    ['freezer_friendly', 'Gut einzufrieren', 'Freezer friendly', 'Si congela bene'],
    ['leftovers', 'Resteverwertung', 'Leftovers', 'Recupero avanzi'],
    ['budget', 'Günstig', 'Budget', 'Economico'],
    ['one_pot', 'Ein-Topf-Gericht', 'One pot', 'Tutto in una pentola'],
    ['sheet_pan', 'Vom Blech', 'Sheet pan', 'In teglia'],
    ['no_cook', 'Ohne Kochen', 'No cooking', 'Senza cottura'],
    ['lunchbox', 'Zum Mitnehmen', 'To go', 'Da portare via'],
    ['project', 'Aufwendig, aber lohnend', 'Worth the effort', 'Impegnativo ma ne vale la pena'],
  ],
  occasion: [
    ['family', 'Familie und Kinder', 'Family and kids', 'Famiglia e bambini'],
    ['guests', 'Für Gäste', 'For guests', 'Per ospiti'],
    ['festive', 'Festlich', 'Festive', 'Per le grandi occasioni'],
    ['party_buffet', 'Party und Buffet', 'Party and buffet', 'Festa e buffet'],
    ['picnic', 'Picknick', 'Picnic', 'Picnic'],
    ['brunch', 'Brunch', 'Brunch', 'Brunch'],
    ['sunday_lunch', 'Sonntagsessen', 'Sunday lunch', 'Pranzo della domenica'],
    ['romantic', 'Zu zweit', 'Dinner for two', 'Cena per due'],
    ['gift', 'Zum Verschenken', 'Food gift', 'Da regalare'],
    theme('birthday'),
    theme('wedding'),
    theme('baptism_communion'),
    theme('mourning'),
  ],
  feast: [
    theme('advent'),
    theme('christmas'),
    theme('new_year'),
    theme('epiphany'),
    theme('carnival'),
    theme('lent'),
    theme('st_joseph'),
    theme('easter'),
    theme('ferragosto'),
    theme('oktoberfest'),
    theme('harvest_festival'),
    theme('all_saints'),
    theme('st_martin'),
    theme('sagra'),
    theme('patron_saint'),
  ],
  season: [theme('spring'), theme('summer'), theme('autumn'), theme('winter')],
  technique: [
    ['baked', 'Aus dem Ofen', 'From the oven', 'Al forno'],
    ['grilled', 'Gegrillt und Barbecue', 'Grilled and barbecue', 'Alla griglia e barbecue'],
    ['pan_fried', 'In der Pfanne', 'Pan fried', 'In padella'],
    ['deep_fried', 'Frittiert', 'Deep fried', 'Fritto'],
    [
      'braised',
      'Geschmort und langsam gegart',
      'Braised and slow-cooked',
      'Brasato e a cottura lenta',
    ],
    ['steamed', 'Gedämpft', 'Steamed', 'Al vapore'],
    ['boiled', 'Gekocht', 'Boiled', 'Bollito'],
    ['fermented', 'Fermentiert', 'Fermented', 'Fermentato'],
    ['smoked', 'Geräuchert', 'Smoked', 'Affumicato'],
    ['cured', 'Gepökelt und luftgetrocknet', 'Cured', 'Stagionato'],
    ['pressure_cooker', 'Schnellkochtopf', 'Pressure cooker', 'Pentola a pressione'],
    ['air_fryer', 'Heißluftfritteuse', 'Air fryer', 'Friggitrice ad aria'],
    ['sous_vide', 'Sous-vide', 'Sous vide', 'Sottovuoto'],
    ['yeast_dough', 'Hefeteig', 'Yeast dough', 'Impasto lievitato'],
    ['sourdough', 'Sauerteig', 'Sourdough', 'Lievito madre'],
    ['homemade_pasta', 'Pasta selbst gemacht', 'Homemade pasta', 'Pasta fatta in casa'],
  ],
  character: [
    ['traditional', 'Traditionell', 'Traditional', 'Tradizionale'],
    ['family_recipe', 'Familienrezept', 'Family recipe', 'Ricetta di famiglia'],
    ['comfort_food', 'Seelenfutter', 'Comfort food', 'Cibo confortante'],
    ['light', 'Leicht und frisch', 'Light and fresh', 'Leggero e fresco'],
    ['hearty', 'Deftig', 'Hearty', 'Sostanzioso'],
    ['spicy', 'Scharf', 'Spicy', 'Piccante'],
    ['sweet_savory', 'Süß-herzhaft', 'Sweet and savory', 'Agrodolce'],
    ['street_food', 'Streetfood', 'Street food', 'Cibo di strada'],
    ['to_try', 'Noch ausprobieren', 'To try', 'Da provare'],
  ],
  main_ingredient: [
    ['pasta', 'Pasta', 'Pasta', 'Pasta'],
    ['rice', 'Reis', 'Rice', 'Riso'],
    ['grains', 'Getreide', 'Grains', 'Cereali'],
    ['potatoes', 'Kartoffeln', 'Potatoes', 'Patate'],
    ['vegetables', 'Gemüse', 'Vegetables', 'Verdure'],
    ['legumes', 'Hülsenfrüchte', 'Legumes', 'Legumi'],
    ['mushrooms', 'Pilze', 'Mushrooms', 'Funghi'],
    ['eggs', 'Eier', 'Eggs', 'Uova'],
    ['cheese', 'Käse', 'Cheese', 'Formaggio'],
    ['beef', 'Rind', 'Beef', 'Manzo'],
    ['pork', 'Schwein', 'Pork', 'Maiale'],
    ['lamb_goat', 'Lamm und Ziege', 'Lamb and goat', 'Agnello e capra'],
    ['poultry', 'Geflügel', 'Poultry', 'Pollame'],
    ['game', 'Wild', 'Game', 'Selvaggina'],
    ['fish', 'Fisch', 'Fish', 'Pesce'],
    ['seafood', 'Meeresfrüchte', 'Seafood', 'Frutti di mare'],
    ['fruit', 'Obst', 'Fruit', 'Frutta'],
    ['chocolate', 'Schokolade', 'Chocolate', 'Cioccolato'],
    ['nuts', 'Nüsse', 'Nuts', 'Frutta secca'],
  ],
  history: [
    theme('ancient_rome'),
    theme('medieval'),
    theme('renaissance_courts'),
    theme('monastic'),
    theme('arab_norman_sicily'),
    theme('habsburg'),
    theme('cucina_povera'),
    theme('pastoral'),
    theme('wartime_postwar'),
    theme('emigrant'),
    theme('ddr'),
    theme('harvest_work'),
    theme('meatless_friday'),
    theme('kosher'),
    theme('halal'),
  ],
};

function rows(
  kind: TermKind,
  list: readonly Row[],
  group: TagGroup | ApplianceGroup | null,
  offset = 0,
): TermSeed[] {
  return list.map(([slug, de, en, it], index) => ({
    id: `${kind}.${slug}`,
    kind,
    group,
    names: { de, en, it },
    sortOrder: offset + index,
  }));
}

// Special equipment only. Stove, camping stove, standard oven, knives, cutting
// boards, basic pots and pans, bowls, sieves and similar are taken for granted.
const APPLIANCES: Record<ApplianceGroup, readonly Row[]> = {
  heat: [
    ['convection_oven', 'Umluftbackofen', 'Convection oven', 'Forno ventilato'],
    ['steam_oven', 'Dampfgarer', 'Steam oven', 'Forno a vapore'],
    ['microwave', 'Mikrowelle', 'Microwave', 'Forno a microonde'],
    ['grill_bbq', 'Grill (Holzkohle oder Gas)', 'Barbecue grill', 'Barbecue'],
    ['smoker', 'Smoker', 'Smoker', 'Affumicatore'],
    ['pizza_oven', 'Pizzaofen', 'Pizza oven', 'Forno per pizza'],
    ['wood_oven', 'Holzofen', 'Wood-fired oven', 'Forno a legna'],
    ['wok', 'Wok', 'Wok', 'Wok'],
    ['dutch_oven', 'Gusseiserner Bräter (Dutch Oven)', 'Dutch oven', 'Pentola in ghisa'],
    ['cast_iron_skillet', 'Gusseisenpfanne', 'Cast iron skillet', 'Padella in ghisa'],
    ['griddle', 'Grillplatte (Plancha)', 'Griddle (plancha)', 'Piastra'],
    ['crepe_pan', 'Crêpes-Pfanne', 'Crêpe pan', 'Padella per crêpes'],
    ['pressure_cooker', 'Schnellkochtopf', 'Pressure cooker', 'Pentola a pressione'],
    ['slow_cooker', 'Slow Cooker', 'Slow cooker', 'Slow cooker'],
    [
      'multicooker',
      'Küchenmaschine mit Kochfunktion',
      'Multicooker',
      'Robot da cucina con cottura',
    ],
    ['air_fryer', 'Heißluftfritteuse', 'Air fryer', 'Friggitrice ad aria'],
    ['deep_fryer', 'Fritteuse', 'Deep fryer', 'Friggitrice'],
    ['sous_vide', 'Sous-vide-Garer', 'Sous vide cooker', 'Roner (sottovuoto)'],
    ['rice_cooker', 'Reiskocher', 'Rice cooker', 'Cuociriso'],
    ['steamer_basket', 'Dämpfeinsatz', 'Steamer basket', 'Cestello per cottura a vapore'],
    ['clay_pot', 'Tontopf (Römertopf)', 'Clay pot', 'Pentola di terracotta'],
    ['tagine', 'Tajine', 'Tagine', 'Tajine'],
    ['fondue_set', 'Fondue-Set', 'Fondue set', 'Set da fonduta'],
    ['raclette', 'Raclette-Grill', 'Raclette grill', 'Raclette'],
    ['waffle_iron', 'Waffeleisen', 'Waffle iron', 'Piastra per waffle'],
  ],
  electric: [
    ['stand_mixer', 'Küchenmaschine mit Rührschüssel', 'Stand mixer', 'Impastatrice planetaria'],
    ['hand_mixer', 'Handrührgerät', 'Hand mixer', 'Sbattitore elettrico'],
    ['immersion_blender', 'Stabmixer', 'Immersion blender', 'Frullatore a immersione'],
    ['blender', 'Standmixer', 'Blender', 'Frullatore'],
    ['food_processor', 'Zerkleinerer (Food Processor)', 'Food processor', 'Robot tritatutto'],
    ['juicer', 'Entsafter', 'Juicer', 'Centrifuga'],
    [
      'spice_grinder',
      'Gewürz- oder Kaffeemühle',
      'Spice or coffee grinder',
      'Macinino per spezie o caffè',
    ],
    ['ice_cream_maker', 'Eismaschine', 'Ice cream maker', 'Gelatiera'],
    ['bread_maker', 'Brotbackautomat', 'Bread maker', 'Macchina del pane'],
    ['dehydrator', 'Dörrautomat', 'Food dehydrator', 'Essiccatore'],
    ['vacuum_sealer', 'Vakuumiergerät', 'Vacuum sealer', 'Macchina sottovuoto'],
  ],
  baking: [
    ['springform', 'Springform', 'Springform pan', 'Tortiera apribile'],
    ['tart_pan', 'Tarteform', 'Tart pan', 'Stampo per crostata'],
    ['loaf_pan', 'Kastenform', 'Loaf pan', 'Stampo da plumcake'],
    ['bundt_pan', 'Gugelhupfform', 'Bundt pan', 'Stampo per ciambella'],
    ['muffin_tin', 'Muffinblech', 'Muffin tin', 'Teglia per muffin'],
    ['baking_stone', 'Pizzastein', 'Pizza stone', 'Pietra refrattaria'],
    ['proofing_basket', 'Gärkörbchen', 'Proofing basket', 'Cestino per lievitazione'],
    ['piping_bag', 'Spritzbeutel', 'Piping bag', 'Sac à poche'],
  ],
  tools: [
    ['kitchen_scale', 'Küchenwaage', 'Kitchen scale', 'Bilancia da cucina'],
    ['thermometer', 'Küchenthermometer', 'Kitchen thermometer', 'Termometro da cucina'],
    ['mortar', 'Mörser', 'Mortar and pestle', 'Mortaio'],
    ['mandoline', 'Gemüsehobel (Mandoline)', 'Mandoline', 'Mandolina'],
    ['spiralizer', 'Spiralschneider', 'Spiralizer', 'Taglia verdure a spirale'],
    ['potato_ricer', 'Kartoffelpresse', 'Potato ricer', 'Schiacciapatate'],
    ['pasta_machine', 'Nudelmaschine', 'Pasta machine', 'Macchina per la pasta'],
    ['meat_grinder', 'Fleischwolf', 'Meat grinder', 'Tritacarne'],
    [
      'ravioli_cutter',
      'Teigrad oder Ravioli-Ausstecher',
      'Ravioli cutter',
      'Rotella o stampo per ravioli',
    ],
    ['gnocchi_board', 'Gnocchi-Brett', 'Gnocchi board', 'Rigagnocchi'],
    ['chitarra', 'Chitarra', 'Chitarra pasta cutter', 'Chitarra'],
    ['kitchen_torch', 'Flambierbrenner', 'Kitchen torch', 'Cannello da cucina'],
    ['cheesecloth', 'Passiertuch', 'Cheesecloth', 'Telo per filtrare'],
    ['skewers', 'Spieße', 'Skewers', 'Spiedini'],
  ],
};

export const TERM_SEED: readonly TermSeed[] = [
  ...rows('course', COURSES, null),
  ...rows('cuisine', CUISINES, null),
  ...Object.entries(TAGS).flatMap(([group, list], groupIndex) =>
    rows('tag', list, group as TagGroup, groupIndex * 100),
  ),
  ...Object.entries(APPLIANCES).flatMap(([group, list], groupIndex) =>
    rows('appliance', list, group as ApplianceGroup, groupIndex * 100),
  ),
];
