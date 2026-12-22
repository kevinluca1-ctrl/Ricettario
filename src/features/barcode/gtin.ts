// Barcodes on food: EAN-13 (Europe and most of the world), UPC-A (North America), EAN-8, UPC-E.
// All of them are GTINs, globally unique numbers, so a code means the same thing in every
// country. Pure functions; the camera only hands over the digits.

export type GtinKind = 'ean13' | 'ean8' | 'upcA' | 'upcE' | 'gtin14';

export type Gtin = {
  /** The code as 13 digits (14 for GTIN-14): the key used everywhere in the app. */
  code: string;
  kind: GtinKind;
};

/** Check digit of the digits before it, by the GS1 rule (weights 3 and 1 from the right). */
export function checkDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    const digit = Number(body[body.length - 1 - i]);
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

const hasValidCheckDigit = (digits: string): boolean =>
  checkDigit(digits.slice(0, -1)) === Number(digits.slice(-1));

/** UPC-E (8 digits, zero suppressed) back to the 12 digit UPC-A it stands for. */
export function expandUpcE(digits: string): string | null {
  if (!/^[01]\d{7}$/.test(digits)) return null;
  const system = digits[0] as string;
  const m = digits.slice(1, 7);
  const check = digits[7] as string;
  const last = m[5] as string;
  let body: string;
  if (last === '0' || last === '1' || last === '2') {
    body = `${m.slice(0, 2)}${last}0000${m.slice(2, 5)}`;
  } else if (last === '3') {
    body = `${m.slice(0, 3)}00000${m.slice(3, 5)}`;
  } else if (last === '4') {
    body = `${m.slice(0, 4)}00000${m[4]}`;
  } else {
    body = `${m.slice(0, 5)}0000${last}`;
  }
  return `${system}${body}${check}`;
}

/**
 * Reads what a scanner or a person typed. Accepts spaces and dashes, checks the check digit,
 * and turns a UPC-A into the 13 digit form with a leading zero, so the same product always
 * has the same key. Null for anything that is not a valid food or retail barcode.
 */
export function parseGtin(input: string): Gtin | null {
  const digits = input.replace(/[\s-]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 13 && hasValidCheckDigit(digits)) return { code: digits, kind: 'ean13' };
  if (digits.length === 12 && hasValidCheckDigit(digits)) {
    return { code: `0${digits}`, kind: 'upcA' };
  }
  if (digits.length === 8 && hasValidCheckDigit(digits)) {
    // A UPC-E starts with 0 or 1 and expands to a valid UPC-A; EAN-8 is used as it is.
    const expanded = expandUpcE(digits);
    if (expanded && hasValidCheckDigit(expanded) && /^[01]/.test(digits) && digits.length === 8) {
      // 0xxxxxxx codes are UPC-E on North American packs; 1xxxxxxx is not used there.
      if (digits[0] === '0') return { code: `0${expanded}`, kind: 'upcE' };
    }
    return { code: digits, kind: 'ean8' };
  }
  if (digits.length === 14 && hasValidCheckDigit(digits)) return { code: digits, kind: 'gtin14' };
  return null;
}

/** The digits shown to people: UPC-A and EAN-13 as they are printed on the pack. */
export function displayGtin(gtin: Gtin): string {
  return gtin.kind === 'upcA' ? gtin.code.slice(1) : gtin.code;
}
