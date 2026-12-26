// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_init.sql';
import m0001 from './0001_terms.sql';
import m0002 from './0002_photo_crop.sql';
import m0003 from './0003_ingredient_alternatives.sql';
import m0004 from './0004_equipment_and_nutrition_flag.sql';
import m0005 from './0005_ingredient_is_liquid.sql';
import m0006 from './0006_photo_thumbnails.sql';
import m0007 from './0007_dish_dictionary.sql';
import m0008 from './0008_photo_attribution.sql';
import m0009 from './0009_online_lookups.sql';
import m0010 from './0010_recipe_wikidata_id.sql';
import m0011 from './0011_pantry_and_shopping.sql';
import m0012 from './0012_stores_and_prices.sql';
import m0013 from './0013_barcodes_and_bought.sql';
import m0014 from './0014_item_kind.sql';
import m0015 from './0015_ingredient_spellings.sql';
import m0016 from './0016_food_aisles.sql';
import m0017 from './0017_learn_cards.sql';
import m0018 from './0018_recipe_translations.sql';
import m0019 from './0019_recycle_bin.sql';
import m0020 from './0020_homes_and_places.sql';
import m0021 from './0021_user_profile.sql';
import m0022 from './0022_my_collections.sql';
import m0023 from './0023_recipe_title_names.sql';
import m0024 from './0024_recipe_spice_level.sql';
import m0025 from './0025_recipe_drafts.sql';
import m0026 from './0026_recipe_batch.sql';
import m0027 from './0027_feedback.sql';
import m0028 from './0028_serving_size.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008,
m0009,
m0010,
m0011,
m0012,
m0013,
m0014,
m0015,
m0016,
m0017,
m0018,
m0019,
m0020,
m0021,
m0022,
m0023,
m0024,
m0025,
m0026,
m0027,
m0028
    }
  }
  