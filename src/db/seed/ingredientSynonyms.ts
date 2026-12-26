// Other names recipe sites and cookbooks use for seeded ingredients. They help the
// ingredient search and the import (Phase 3.3) find the canonical ingredient.
// Only names that clearly mean the same thing. A general word that people use for the plain kind
// ("Mehl", "flour") is listed in features/ingredients/generalNames too, so it is never read out
// of a longer name ("rice flour").

type Synonyms = { de?: string[]; en?: string[]; it?: string[] };

export const INGREDIENT_SYNONYMS: Readonly<Record<string, Synonyms>> = {
  quark: { de: ['Speisequark', 'Topfen'], en: ['Curd cheese'] },
  bread: { de: ['Toastbrot', 'Toast'], en: ['Toast bread', 'Toast'], it: ['Pancarré'] },
  parmigiano: { de: ['Parmesan'], en: ['Parmesan'], it: ['Parmigiano'] },
  vanilla_sugar: { de: ['Vanillinzucker'] },
  cream: {
    de: ['Schlagsahne', 'Süße Sahne'],
    en: ['Heavy cream', 'Double cream', 'Whipping cream'],
    it: ['Panna fresca', 'Panna da montare'],
  },
  black_pepper: { de: ['Pfeffer'], en: ['Pepper'], it: ['Pepe'] },
  espresso: { de: ['Kaffee'], en: ['Coffee'], it: ['Caffè'] },
  powdered_sugar: { en: ['Icing sugar', "Confectioners' sugar"] },
  cornstarch: { de: ['Maisstärke'], en: ['Cornflour', 'Corn starch'], it: ['Maizena'] },
  eggplant: { en: ['Aubergine'] },
  zucchini: { en: ['Courgette'] },
  coriander_leaves: { en: ['Cilantro'] },
  spring_onion: { de: ['Lauchzwiebel'], en: ['Scallion', 'Green onion'] },
  bell_pepper: { de: ['Paprikaschote'] },
  chili_pepper: { de: ['Chili'], en: ['Chili'] },
  bacon: { de: ['Frühstücksspeck', 'Bacon'], en: ['Streaky bacon'] },
  garlic: { de: ['Knoblauchzehe'], en: ['Garlic clove'], it: ["Spicchio d'aglio"] },
  extra_virgin_olive_oil: {
    de: ['Olivenöl extra vergine'],
    en: ['EVOO'],
    it: ['Olio extravergine di oliva', 'Olio EVO'],
  },
  sugar: {
    de: ['Kristallzucker', 'Weißer Zucker'],
    en: ['Granulated sugar', 'Caster sugar'],
    it: ['Zucchero semolato'],
  },
  egg_yolk: { de: ['Eidotter'] },
  fresh_yeast: { it: ['Lievito di birra'] },
  clarified_butter: { de: ['Ghee'], en: ['Ghee'], it: ['Ghee'] },
  raisins: { de: ['Sultaninen'], en: ['Sultanas'], it: ['Uva sultanina'] },
  cornmeal: { de: ['Polenta'], en: ['Polenta'], it: ['Polenta', 'Farina per polenta'] },
  flour_405: {
    de: ['Mehl', 'Weizenmehl', 'Haushaltsmehl', 'Weißmehl'],
    en: ['Flour', 'All-purpose flour', 'AP flour', 'Wheat flour', 'White flour'],
    it: ['Farina', 'Farina bianca', 'Farina di frumento', 'Farina di grano tenero'],
  },
  flour_00: { en: ['Tipo 00 flour', 'Type 00 flour'], it: ['Farina tipo 00', 'Farina di tipo 00'] },
  flour_wholewheat: { de: ['Weizenvollkornmehl'], en: ['Whole wheat flour', 'Wholemeal flour'] },
};
