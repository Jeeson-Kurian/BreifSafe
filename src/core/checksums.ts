/**
 * Check-digit validators for identifiers we redact.
 *
 * A pure regex for "11 digits" or "10 digits" fires on every reference number
 * in a letter. Validating the check digit keeps the false-positive rate low
 * without letting real identifiers slip through.
 */

/** IBAN lengths for the countries we expect in DACH mail (plus common EU ones). */
export const IBAN_LENGTHS: Readonly<Record<string, number>> = {
  AT: 20, BE: 16, BG: 22, CH: 21, CZ: 24, DE: 22, DK: 18, ES: 24, FI: 18,
  FR: 27, GB: 22, HR: 21, HU: 28, IE: 22, IT: 27, LI: 21, LU: 20, NL: 18,
  NO: 15, PL: 28, PT: 25, RO: 24, SE: 24, SI: 19, SK: 24,
};

/** ISO 13616 mod-97 check. Expects the IBAN without spaces. */
export function isValidIban(raw: string): boolean {
  const iban = raw.toUpperCase();
  const expected = IBAN_LENGTHS[iban.slice(0, 2)];
  if (expected === undefined || iban.length !== expected) return false;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) return false;

  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const value = ch >= 'A' && ch <= 'Z' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const digit of value) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

/**
 * Austrian social security number (Sozialversicherungsnummer), 10 digits:
 * NNN C DDMMYY. The 4th digit is a weighted mod-11 check digit.
 */
export function isValidAustrianSvnr(raw: string): boolean {
  const digits = raw.replace(/\s/g, '');
  if (!/^\d{10}$/.test(digits)) return false;
  if (digits[0] === '0') return false;

  const weights = [3, 7, 9, 0, 5, 8, 4, 2, 1, 6];
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (weights[i] ?? 0);
  const check = sum % 11;
  return check !== 10 && check === Number(digits[3]);
}

/**
 * German tax identification number (Steuer-ID), 11 digits,
 * check digit per ISO 7064 MOD 11,10.
 */
export function isValidGermanTaxId(raw: string): boolean {
  const digits = raw.replace(/\s/g, '');
  if (!/^\d{11}$/.test(digits)) return false;
  if (digits[0] === '0') return false;
  return germanTaxIdCheckDigit(digits.slice(0, 10)) === Number(digits[10]);
}

/** Exposed for tests and for generating sample data. */
export function germanTaxIdCheckDigit(firstTen: string): number {
  let product = 10;
  for (const ch of firstTen) {
    let sum = (Number(ch) + product) % 10;
    if (sum === 0) sum = 10;
    product = (sum * 2) % 11;
  }
  const check = 11 - product;
  return check === 10 ? 0 : check;
}
