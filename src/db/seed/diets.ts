// Diet definitions (F42, decisions D10). Rules are data: thresholds can be edited
// later in settings without code changes. Per portion unless the metric says otherwise.
import type { DietMetric } from '@/features/diets/classifyDiets';
import type { DietDefinitionType, DietFlag } from '../schema/types';

export type DietSeed = {
  id: string;
  type: DietDefinitionType;
  names: { de: string; en: string; it: string };
  excludedFlags: DietFlag[];
  thresholds: Partial<Record<DietMetric, { max?: number; min?: number }>>;
};

export const DIET_SEED: readonly DietSeed[] = [
  {
    id: 'vegetarian',
    type: 'exclusion',
    names: { de: 'Vegetarisch', en: 'Vegetarian', it: 'Vegetariano' },
    excludedFlags: ['meat', 'fish'],
    thresholds: {},
  },
  {
    id: 'vegan',
    type: 'exclusion',
    names: { de: 'Vegan', en: 'Vegan', it: 'Vegano' },
    excludedFlags: ['animal_origin'],
    thresholds: {},
  },
  {
    id: 'pescatarian',
    type: 'exclusion',
    names: { de: 'Pescetarisch', en: 'Pescatarian', it: 'Pescetariano' },
    excludedFlags: ['meat'],
    thresholds: {},
  },
  // Only animal products; spices, herbs, water and salt are ignored.
  {
    id: 'carnivore',
    type: 'macro_threshold',
    names: { de: 'Carnivor', en: 'Carnivore', it: 'Carnivoro' },
    excludedFlags: [],
    thresholds: { animalWeightPct: { min: 100 } },
  },
  {
    id: 'keto',
    type: 'macro_threshold',
    names: { de: 'Keto', en: 'Keto', it: 'Cheto' },
    excludedFlags: [],
    thresholds: { carbsG: { max: 10 } },
  },
  // Common definition: under 26 % of energy from carbohydrates.
  {
    id: 'low_carb',
    type: 'macro_threshold',
    names: { de: 'Low Carb', en: 'Low carb', it: 'Low carb' },
    excludedFlags: [],
    thresholds: { carbsEnergyPct: { max: 26 } },
  },
  // EU Regulation 1924/2006: "sugar-free" at most 0.5 g sugars per 100 g.
  {
    id: 'sugar_free',
    type: 'mixed',
    names: { de: 'Zuckerfrei', en: 'Sugar-free', it: 'Senza zucchero' },
    excludedFlags: ['added_sugar'],
    thresholds: { sugarPer100g: { max: 0.5 } },
  },
  // EU Regulation 1924/2006: "low sugar" at most 5 g sugars per 100 g.
  {
    id: 'low_sugar',
    type: 'macro_threshold',
    names: { de: 'Zuckerarm', en: 'Low sugar', it: 'A basso contenuto di zuccheri' },
    excludedFlags: [],
    thresholds: { sugarPer100g: { max: 5 } },
  },
  {
    id: 'gluten_free',
    type: 'exclusion',
    names: { de: 'Glutenfrei', en: 'Gluten-free', it: 'Senza glutine' },
    excludedFlags: ['gluten'],
    thresholds: {},
  },
  {
    id: 'lactose_free',
    type: 'exclusion',
    names: { de: 'Laktosefrei', en: 'Lactose-free', it: 'Senza lattosio' },
    excludedFlags: ['lactose'],
    thresholds: {},
  },
  // EU Regulation 1924/2006: "high protein" at least 20 % of energy from protein.
  {
    id: 'high_protein',
    type: 'macro_threshold',
    names: { de: 'Proteinreich', en: 'High protein', it: 'Ricco di proteine' },
    excludedFlags: [],
    thresholds: { proteinEnergyPct: { min: 20 } },
  },
];
