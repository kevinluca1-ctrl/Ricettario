import type { StoreKind } from '../schema/types';

type StoreSeed = {
  id: string;
  name: string;
  kind: StoreKind;
  country: 'DE' | 'IT' | null;
  sortOrder: number;
};

const row = (
  id: string,
  name: string,
  kind: StoreKind,
  country: StoreSeed['country'],
  sortOrder: number,
): StoreSeed => ({ id, name, kind, country, sortOrder });

/** Common chains in Germany and Italy (F50). Everything else is typed in by the user. */
export const STORE_SEED: readonly StoreSeed[] = [
  row('aldi', 'Aldi', 'discount', 'DE', 1),
  row('lidl', 'Lidl', 'discount', null, 2),
  row('rewe', 'REWE', 'supermarket', 'DE', 3),
  row('edeka', 'Edeka', 'supermarket', 'DE', 4),
  row('kaufland', 'Kaufland', 'supermarket', 'DE', 5),
  row('penny', 'Penny', 'discount', 'DE', 6),
  row('netto', 'Netto', 'discount', 'DE', 7),
  row('norma', 'Norma', 'discount', 'DE', 8),
  row('dm', 'dm', 'drugstore', 'DE', 9),
  row('rossmann', 'Rossmann', 'drugstore', 'DE', 10),
  row('conad', 'Conad', 'supermarket', 'IT', 20),
  row('coop', 'Coop', 'supermarket', 'IT', 21),
  row('esselunga', 'Esselunga', 'supermarket', 'IT', 22),
  row('eurospin', 'Eurospin', 'discount', 'IT', 23),
  row('carrefour', 'Carrefour', 'supermarket', 'IT', 24),
  row('md', 'MD', 'discount', 'IT', 25),
  row('pam', 'Pam', 'supermarket', 'IT', 26),
  row('despar', 'Despar', 'supermarket', 'IT', 27),
];
