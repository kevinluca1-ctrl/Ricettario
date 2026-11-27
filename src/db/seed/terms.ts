// Term library seed: cuisines, courses and tags. Row: [slug, de, en, it].
// Ids are `<kind>.<slug>` and stable: recipes and backups point to them.
// The list order is the display order in pickers.
import type { TagGroup, TermKind } from '../schema/types';

type Row = readonly [slug: string, de: string, en: string, it: string];

export type TermSeed = {
  id: string;
  kind: TermKind;
  group: TagGroup | null;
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
  ['eastern_european', 'Osteuropäisch', 'Eastern European', "Dell'Europa orientale"],
  ['scandinavian', 'Skandinavisch', 'Scandinavian', 'Scandinava'],
  ['british_irish', 'Britisch und irisch', 'British and Irish', 'Britannica e irlandese'],
  ['middle_eastern', 'Nahöstlich', 'Middle Eastern', 'Mediorientale'],
  ['persian', 'Persisch', 'Persian', 'Persiana'],
  ['north_african', 'Nordafrikanisch', 'North African', 'Nordafricana'],
  ['african', 'Afrikanisch', 'African', 'Africana'],
  ['indian', 'Indisch', 'Indian', 'Indiana'],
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

const TAGS: Record<TagGroup, readonly Row[]> = {
  effort: [
    ['quick', 'Schnell', 'Quick', 'Veloce'],
    ['under_30_min', 'Unter 30 Minuten', 'Under 30 minutes', 'In meno di 30 minuti'],
    ['easy_weeknight', 'Feierabendküche', 'Easy weeknight', 'Cena veloce infrasettimanale'],
    ['make_ahead', 'Gut vorzubereiten', 'Make ahead', 'Si prepara in anticipo'],
    ['one_pot', 'Ein-Topf-Gericht', 'One pot', 'Tutto in una pentola'],
    ['sheet_pan', 'Vom Blech', 'Sheet pan', 'In teglia'],
    ['no_cook', 'Ohne Kochen', 'No cook', 'Senza cottura'],
    ['batch_cooking', 'Vorkochen', 'Batch cooking', 'Cucina in grandi quantità'],
    ['freezer_friendly', 'Gut einzufrieren', 'Freezer friendly', 'Si congela bene'],
    ['leftovers', 'Resteverwertung', 'Leftovers', 'Recupero avanzi'],
    ['budget', 'Günstig', 'Budget', 'Economico'],
    ['project', 'Aufwendig, aber lohnend', 'Weekend project', 'Impegnativo ma ne vale la pena'],
  ],
  occasion: [
    ['family', 'Familienessen', 'Family meal', 'Pranzo in famiglia'],
    ['kids', 'Kinderfreundlich', 'Kid friendly', 'Adatto ai bambini'],
    ['guests', 'Für Gäste', 'For guests', 'Per ospiti'],
    ['party_buffet', 'Party und Buffet', 'Party and buffet', 'Festa e buffet'],
    ['picnic', 'Picknick', 'Picnic', 'Picnic'],
    ['lunchbox', 'Zum Mitnehmen', 'Lunchbox', 'Schiscetta'],
    ['brunch', 'Brunch', 'Brunch', 'Brunch'],
    ['sunday_lunch', 'Sonntagsessen', 'Sunday lunch', 'Pranzo della domenica'],
    ['romantic', 'Zu zweit', 'Dinner for two', 'Cena per due'],
    ['gift', 'Zum Verschenken', 'Food gift', 'Da regalare'],
  ],
  technique: [
    ['baked', 'Aus dem Ofen', 'Baked', 'Al forno'],
    ['roasted', 'Ofengebraten', 'Roasted', 'Arrosto'],
    ['grilled', 'Gegrillt', 'Grilled', 'Alla griglia'],
    ['bbq', 'Barbecue', 'Barbecue', 'Barbecue'],
    ['pan_fried', 'In der Pfanne', 'Pan fried', 'In padella'],
    ['deep_fried', 'Frittiert', 'Deep fried', 'Fritto'],
    ['braised', 'Geschmort', 'Braised', 'Brasato'],
    ['slow_cooked', 'Langsam gegart', 'Slow cooked', 'Cottura lenta'],
    ['steamed', 'Gedämpft', 'Steamed', 'Al vapore'],
    ['boiled', 'Gekocht', 'Boiled', 'Bollito'],
    ['raw', 'Roh', 'Raw', 'Crudo'],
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
    ['classic', 'Klassiker', 'Classic', 'Classico'],
    ['traditional', 'Traditionell', 'Traditional', 'Tradizionale'],
    ['family_recipe', 'Familienrezept', 'Family recipe', 'Ricetta di famiglia'],
    ['comfort_food', 'Seelenfutter', 'Comfort food', 'Cibo confortante'],
    ['light', 'Leicht', 'Light', 'Leggero'],
    ['hearty', 'Deftig', 'Hearty', 'Sostanzioso'],
    ['spicy', 'Scharf', 'Spicy', 'Piccante'],
    ['sweet_savory', 'Süß-herzhaft', 'Sweet and savory', 'Agrodolce'],
    ['fresh', 'Frisch', 'Fresh', 'Fresco'],
    ['street_food', 'Streetfood', 'Street food', 'Cibo di strada'],
    ['festive', 'Festlich', 'Festive', 'Festivo'],
    ['rustic', 'Rustikal', 'Rustic', 'Rustico'],
    ['elegant', 'Raffiniert', 'Elegant', 'Raffinato'],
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
};

function rows(
  kind: TermKind,
  list: readonly Row[],
  group: TagGroup | null,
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

export const TERM_SEED: readonly TermSeed[] = [
  ...rows('course', COURSES, null),
  ...rows('cuisine', CUISINES, null),
  ...Object.entries(TAGS).flatMap(([group, list], groupIndex) =>
    rows('tag', list, group as TagGroup, groupIndex * 100),
  ),
];
