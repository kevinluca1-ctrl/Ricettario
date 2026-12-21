/** @jest-environment node */
import { lookupBarcode } from '../lookup';
import { parsePackText, parseProduct, productUrl } from '../product';

describe('pack text', () => {
  it('reads common ways of writing the content', () => {
    expect(parsePackText('500 g')).toEqual({ quantity: 500, unit: 'g' });
    expect(parsePackText('1,5 l')).toEqual({ quantity: 1.5, unit: 'l' });
    expect(parsePackText('250ml')).toEqual({ quantity: 250, unit: 'ml' });
    expect(parsePackText('1 kg')).toEqual({ quantity: 1, unit: 'kg' });
    expect(parsePackText('75 cl')).toEqual({ quantity: 750, unit: 'ml' });
    expect(parsePackText('12 Stück')).toEqual({ quantity: 12, unit: 'pc' });
  });
  it('multiplies out a multipack', () => {
    expect(parsePackText('6 x 125 g')).toEqual({ quantity: 750, unit: 'g' });
    expect(parsePackText('4×250 ml')).toEqual({ quantity: 1, unit: 'l' });
  });
  it('gives nothing for text without an amount', () => {
    expect(parsePackText('family size')).toBeNull();
    expect(parsePackText('')).toBeNull();
    expect(parsePackText(null)).toBeNull();
  });
});

describe('product answer', () => {
  const answer = {
    status: 1,
    product: {
      product_name: 'Spaghetti n.5',
      product_name_de: 'Spaghetti Nr. 5',
      brands: 'Barilla,Other',
      quantity: '500 g',
      categories_tags: ['en:pasta', 'en:spaghetti'],
    },
  };
  it('prefers the name in the user language and keeps the first brand', () => {
    expect(parseProduct(answer, 'de')).toMatchObject({
      name: 'Spaghetti Nr. 5',
      brand: 'Barilla',
      quantity: 500,
      unit: 'g',
      categories: ['pasta', 'spaghetti'],
    });
    expect(parseProduct(answer, 'it')?.name).toBe('Spaghetti n.5');
  });
  it('falls back to the numeric quantity', () => {
    const draft = parseProduct(
      {
        status: 1,
        product: { product_name: 'Milk', product_quantity: '1000', product_quantity_unit: 'ml' },
      },
      'en',
    );
    expect(draft).toMatchObject({ quantity: 1, unit: 'l' });
  });
  it('is null for an unknown code or an answer without a name', () => {
    expect(parseProduct({ status: 0 }, 'en')).toBeNull();
    expect(parseProduct({ status: 1, product: { brands: 'X' } }, 'en')).toBeNull();
    expect(parseProduct('nonsense', 'en')).toBeNull();
  });
  it('asks for names of the chosen region and sends only the code', () => {
    const url = productUrl('4006381333931', 'northAmerica', 'en');
    expect(url).toContain('/api/v2/product/4006381333931.json');
    expect(url).toContain('cc=us');
    expect(url).toContain('lc=en');
  });
});

describe('lookup', () => {
  const fetcher = (status: number, body: unknown) => async () => ({
    status,
    json: async () => body,
  });
  it('finds, reports unknown and reports offline', async () => {
    const found = await lookupBarcode(
      '4006381333931',
      'de',
      'de',
      fetcher(200, { status: 1, product: { product_name: 'Stift' } }),
    );
    expect(found).toMatchObject({ status: 'found', product: { name: 'Stift' } });
    expect(await lookupBarcode('4006381333931', 'de', 'de', fetcher(404, {}))).toEqual({
      status: 'unknown',
    });
    expect(await lookupBarcode('4006381333931', 'de', 'de', fetcher(200, { status: 0 }))).toEqual({
      status: 'unknown',
    });
    expect(await lookupBarcode('4006381333931', 'de', 'de', fetcher(503, {}))).toEqual({
      status: 'offline',
    });
    expect(
      await lookupBarcode('4006381333931', 'de', 'de', async () => {
        throw new Error('no network');
      }),
    ).toEqual({ status: 'offline' });
  });
});
