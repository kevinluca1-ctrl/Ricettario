// Other names recipe sites and cookbooks use for seeded ingredients. They help the
// ingredient search and the import (Phase 3.3) find the canonical ingredient.
// Only names that clearly mean the same thing; a vague word ("Mehl", "flour") stays a
// question in the import instead.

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
};
