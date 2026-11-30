/**
 * Rule-based PII detectors for German-language official mail (AT/DE).
 *
 * This layer runs first and never depends on a model, so redaction still
 * works when Gemini Nano is unavailable. The on-device model only *adds*
 * detections (mostly names); it can never remove one found here.
 *
 * Design rule: when in doubt, over-redact. A missing house number makes an
 * explanation slightly worse; a leaked IBAN cannot be taken back.
 */
import { IBAN_LENGTHS, isValidAustrianSvnr, isValidGermanTaxId, isValidIban } from './checksums.ts';
import type { Detection, EntityKind } from './types.ts';
import { LOWER_CHARS, UPPER_CHARS } from './unicode.ts';

// Unicode classes (all regexes using them carry the `u` flag) so names such as
// "Ayşe", "Łukasz" or "Đorđević" are redacted whole, not cut at the first
// non-German letter.
const NAME_WORD = `[${UPPER_CHARS}][${LOWER_CHARS}'’]+(?:-[${UPPER_CHARS}][${LOWER_CHARS}'’]+)?`;
const TITLES = String.raw`(?:(?:Dr|Mag|Prof|Ing|Dipl\.-Ing|DI|DDr|Univ\.-Prof)\.?\s+)*`;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function detection(text: string, start: number, end: number, kind: EntityKind): Detection {
  return { start, end, kind, text: text.slice(start, end), source: 'rule' };
}

/**
 * Span of capture group `group` in a match. Every pattern in this file keeps
 * the group it collects at the *end* of the match (trailing context goes into
 * a lookahead), so the span follows from the match alone. This avoids the
 * `d` (hasIndices) flag, which some mobile JavaScript engines do not support.
 */
function groupSpan(m: RegExpExecArray, group: number): [number, number] | null {
  const value = m[group];
  if (value === undefined || !m[0].endsWith(value)) return null;
  const end = m.index + m[0].length;
  return [end - value.length, end];
}

/** Collects capture group `group` (or the whole match) of every match. */
function collect(text: string, re: RegExp, kind: EntityKind, group = 0, accept?: (value: string) => boolean): Detection[] {
  const out: Detection[] = [];
  for (const m of text.matchAll(re)) {
    const span = groupSpan(m, group);
    if (!span) continue;
    const [start, end] = span;
    const value = text.slice(start, end);
    if (value.trim().length === 0) continue;
    if (accept && !accept(value)) continue;
    out.push(detection(text, start, end, kind));
  }
  return out;
}

/* ------------------------------------------------------------------ IBAN */

/**
 * IBANs are printed in groups of four with spaces, often followed directly by
 * "BIC ...". A greedy regex swallows the following word, so we walk forward
 * from each country prefix and take exactly the country's IBAN length.
 */
export function detectIbans(text: string): Detection[] {
  const out: Detection[] = [];
  for (const m of text.matchAll(/\b([A-Z]{2})\d{2}/g)) {
    const country = m[1] ?? '';
    const expected = IBAN_LENGTHS[country];
    if (expected === undefined) continue;

    const start = m.index;
    let i = start;
    let compact = '';
    while (i < text.length && compact.length < expected) {
      const ch = text[i] ?? '';
      if (/[A-Za-z0-9]/.test(ch)) {
        compact += ch.toUpperCase();
        i++;
      } else if (ch === ' ' && /[A-Za-z0-9]/.test(text[i + 1] ?? '')) {
        i++;
      } else {
        break;
      }
    }
    if (compact.length === expected && isValidIban(compact) && !/[A-Za-z0-9]/.test(text[i] ?? '')) {
      out.push(detection(text, start, i, 'IBAN'));
    }
  }
  return out;
}

/* ------------------------------------------------------------ labelled IDs */

/**
 * Labels that introduce an identifier. The value after the label is redacted,
 * the label itself is kept so the cloud model still knows what kind of number
 * the letter refers to.
 */
const LABELS: ReadonlyArray<[EntityKind, readonly string[]]> = [
  ['TAX_ID', ['Steueridentifikationsnummer', 'Steuer-Identifikationsnummer', 'Identifikationsnummer', 'Steuer-ID', 'Steuer-IdNr.', 'IdNr.', 'Steuernummer', 'St.-Nr.', 'StNr.', 'UID-Nummer', 'UID-Nr.', 'USt-IdNr.']],
  ['SOCIAL_SECURITY', ['Sozialversicherungsnummer', 'SV-Nummer', 'SV-Nr.', 'VSNR', 'Rentenversicherungsnummer', 'Versichertennummer', 'Krankenversichertennummer']],
  ['REFERENCE', [
    'Aktenzeichen', 'Az.', 'Geschäftszahl', 'GZ', 'Gz.', 'Zahl', 'Bescheidnummer', 'Kassenzeichen',
    'Kundennummer', 'Kunden-Nr.', 'Kundennr.', 'Vertragsnummer', 'Vertrags-Nr.', 'Rechnungsnummer',
    'Rechnungs-Nr.', 'Mitgliedsnummer', 'Mitglieds-Nr.', 'Versicherungsnummer', 'Vers.-Nr.',
    'Polizzennummer', 'Polizze', 'Policennummer', 'Zahlungsreferenz', 'Verwendungszweck',
    'Mandatsreferenz', 'Gläubiger-ID', 'Personenkennzahl', 'Matrikelnummer', 'Antragsnummer',
    'Fallnummer', 'Zählpunkt', 'Zählernummer', 'Kontonummer', 'Konto-Nr.', 'Ihr Zeichen', 'Unser Zeichen',
    'Personalnummer', 'BG-Nummer', 'BG-Nr.', 'Nummer der Bedarfsgemeinschaft', 'Ausweisnummer', 'Passnummer', 'Reisepassnummer', 'Kfz-Kennzeichen',
    'Amtliches Kennzeichen', 'Kennzeichen',
  ]],
];

const LABEL_RE = new RegExp(
  `(?<![${UPPER_CHARS}${LOWER_CHARS}])(${LABELS.flatMap(([, l]) => l)
    .sort((a, b) => b.length - a.length)
    .map(escapeRegex)
    .join('|')})(?![${LOWER_CHARS}])`,
  'gu',
);

const LABEL_KIND = new Map<string, EntityKind>(
  LABELS.flatMap(([kind, labels]) => labels.map((label): [string, EntityKind] => [label, kind])),
);

/**
 * Reads the identifier after a label: tokens made of letters, digits, "/", "-"
 * and "." separated by single spaces. Stops at the first token without a digit,
 * so "Kundennummer: 4711 0815 vom 3.11." stops before "vom".
 */
function takeIdentifier(text: string, from: number): [number, number] | null {
  let i = from;
  while (i < text.length && /[ \t:.#]/.test(text[i] ?? '')) i++;
  const start = i;
  let end = start;

  const token = /[A-Za-z0-9ÄÖÜäöü][A-Za-z0-9ÄÖÜäöü/\-.]*/y;
  let previousHadDigit = false;
  while (true) {
    token.lastIndex = i;
    const m = token.exec(text);
    if (!m) break;
    const hasDigit = /\d/.test(m[0]);
    // A short uppercase suffix after a numeric token belongs to the ID
    // (licence plates such as "K-482 AB", case numbers such as "4711 AB").
    const isSuffix = previousHadDigit && /^[A-Z]{1,3}$/.test(m[0]);
    if (!hasDigit && !isSuffix) break;
    previousHadDigit = hasDigit;
    end = i + m[0].replace(/[.\-/]+$/, '').length;
    i += m[0].length;
    if (text[i] === ' ' && /[A-Za-z0-9]/.test(text[i + 1] ?? '')) {
      i++;
    } else {
      break;
    }
  }
  return end > start ? [start, end] : null;
}

export function detectLabelledIdentifiers(text: string): Detection[] {
  // BICs carry no digits, so they get their own pattern instead of takeIdentifier().
  const out: Detection[] = collect(
    text,
    /\b(?:BIC|SWIFT)(?:[- ]?Code)?\s*:?\s*([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/g,
    'BIC',
    1,
  );
  for (const m of text.matchAll(LABEL_RE)) {
    const label = m[1] ?? '';
    const kind = LABEL_KIND.get(label) ?? 'REFERENCE';
    const span = takeIdentifier(text, m.index + label.length);
    if (span) out.push(detection(text, span[0], span[1], kind));
  }
  return out;
}

/* ------------------------------------------------ unlabelled national IDs */

export function detectNationalIds(text: string): Detection[] {
  return [
    // German Steuer-ID, printed as 11 digits or 2-3-3-3 groups.
    ...collect(text, /(?<![\d,.])\d{2} ?\d{3} ?\d{3} ?\d{3}(?!\d|,\d)/g, 'TAX_ID', 0, isValidGermanTaxId),
    // Austrian SVNR, printed as "1234 010190" or "1234010190".
    ...collect(text, /(?<![\d,.])\d{4} ?\d{6}(?!\d|,\d)/g, 'SOCIAL_SECURITY', 0, isValidAustrianSvnr),
  ];
}

/* ------------------------------------------------------- contact details */

export function detectContacts(text: string): Detection[] {
  return [
    ...collect(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'EMAIL'),
    // International format: +43 664 1234567, 0049 (0)89 123456, +43/1/4000-0
    ...collect(text, /(?<![\w+])(?:\+|00)(?:43|49|41|39|36|420|421|386)[ /-]?(?:\(0\))?[ /-]?\d{1,5}(?:[ /-]?\d{2,}){1,4}/g, 'PHONE'),
    // Labelled national numbers: "Tel.: 0463 2700-1234"
    ...collect(text, /(?:Tel(?:efon)?|Fax|Mobil|Handy|Telefax|Rufnummer)\.?(?:\s*(?:Nr\.?|nummer))?\s*:?\s*(0\d{1,5}(?:[ /-]?\d{2,}){1,4})/gi, 'PHONE', 1),
    // Unlabelled mobile numbers: Austrian 0650–0699, German 015x/016x/017x.
    ...collect(text, /(?<![\d,.])0(?:6[5-9]\d|1[5-7]\d{1,2})[ /-]?\d{3,4}[ -]?\d{2,5}(?!\d|,\d)/g, 'PHONE'),
  ];
}

/* ----------------------------------------------------- postal addresses */

const STREET_SUFFIX = '(?:straße|strasse|str\\.|gasse|weg|platz|allee|ring|ufer|damm|steig|zeile|markt|kai|lände|promenade|chaussee|graben)';
const STREET_WORD = '(?:Straße|Strasse|Gasse|Weg|Platz|Allee|Ring|Ufer|Damm|Zeile|Markt|Kai|Lände|Promenade|Graben)';
const HOUSE_NUMBER = '[ \\t]+\\d+[a-zA-Z]?(?:[ \\t]*[/-][ \\t]*\\d+[a-zA-Z]?)*';

export function detectAddresses(text: string): Detection[] {
  return [
    // Compound street names: "Mariannengasse 1", "Heiglhofstraße 70/3", "Dr.-Karl-Renner-Ring 3"
    ...collect(
      text,
      new RegExp(`(?<![${LOWER_CHARS}${UPPER_CHARS}.-])(?:[${UPPER_CHARS}][${LOWER_CHARS}.]*-)*[${UPPER_CHARS}][${LOWER_CHARS}]*${STREET_SUFFIX}${HOUSE_NUMBER}`, 'gu'),
      'ADDRESS',
    ),
    // Separate street word: "Neuer Platz 1", "Am Alten Markt 4"
    ...collect(
      text,
      new RegExp(`(?<![${LOWER_CHARS}${UPPER_CHARS}])(?:[${UPPER_CHARS}][${LOWER_CHARS}]+[ \\t]){1,2}${STREET_WORD}${HOUSE_NUMBER}`, 'gu'),
      'ADDRESS',
    ),
    ...collect(text, /\bPostfach[ \t]+\d+/g, 'ADDRESS'),
    // Recipient address blocks: the street is the line right above the postcode,
    // whatever it is called ("Lakeside-Park B11/3", "Siedlung 4").
    ...collect(
      text,
      new RegExp(`^[ \\t]*(?:Frau|Herrn?)\\b[^\\n]*\\n(?:[^\\n]*\\n){0,3}?[ \\t]*([^\\n]*\\d[^\\n]*?)(?=[ \\t]*\\n(?:[ \\t]*\\n)*[ \\t]*(?:[AD]-|AT-|DE-)?\\d{4,5}[ \\t]+[${UPPER_CHARS}])`, 'gmu'),
      'ADDRESS',
      1,
      (line) => line.length <= 45 && !line.includes(':') && !/^\s*(?:[AD]-|AT-|DE-)?\d{4,5}\s/.test(line),
    ),
    // Postcode + city at the start of a line or after a separator (",", "·", "|"):
    // "9020 Klagenfurt am Wörthersee", "D-80805 München", "…gasse 1, 9020 Klagenfurt"
    ...collect(
      text,
      new RegExp(`(?:^|[,·|])[ \\t]*((?:[AD]-|AT-|DE-)?\\d{4,5}[ \\t]+[${UPPER_CHARS}][${LOWER_CHARS}]+(?:[ \\t-]+(?:am|an der|im|bei|ob der|[${UPPER_CHARS}][${LOWER_CHARS}]+))*)`, 'gmu'),
      'POSTCODE_CITY',
      1,
    ),
  ];
}

/* ------------------------------------------------------- dates of birth */

export function detectDatesOfBirth(text: string): Detection[] {
  return collect(
    text,
    /(?:geb(?:oren)?\.?(?:\s+am)?|Geburtsdatum|Geb\.-Datum|Geb\.-Dat\.)\s*:?\s*(\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4})/gi,
    'DATE_OF_BIRTH',
    1,
  );
}

/* ---------------------------------------------------------------- names */

/**
 * Names that the letter structure gives away, without any model:
 * salutations, address-block honorifics and "Name:" style labels.
 */
export function detectStructuralNames(text: string): Detection[] {
  const nameGroup = `(${NAME_WORD}(?:[ \\t]${NAME_WORD}){0,3})`;
  return [
    ...collect(text, new RegExp(`Sehr geehrte[rs]?[ \\t]+(?:Frau|Herrn?)[ \\t]+${TITLES}${nameGroup}`, 'gu'), 'PERSON', 1),
    // "Frau Mag. Petra Hollmann", and address blocks where the name follows "Herrn" on the next line.
    ...collect(text, new RegExp(`(?<![${LOWER_CHARS}${UPPER_CHARS}])(?:Frau|Herrn?)[ \\t]*\\n?[ \\t]*${TITLES}${nameGroup}`, 'gu'), 'PERSON', 1),
    // Address blocks after OCR, which often puts a blank line after "Frau" / "Herrn":
    // the honorific alone on its line, then a line that is only a name.
    ...collect(text, new RegExp(`^[ \\t]*(?:Frau|Herrn?)[ \\t]*\\n(?:[ \\t]*\\n)+[ \\t]*${TITLES}${nameGroup}(?=[ \\t]*$)`, 'gmu'), 'PERSON', 1),
    // Academic titles give a name away anywhere: "Wahlärztin Dr. Martina Steiner", "Mag.a Lena Huber".
    ...collect(
      text,
      new RegExp(`(?<![${LOWER_CHARS}${UPPER_CHARS}.-])(?:Dr|Mag(?:a|\\.a)?|Prof|DI|DDr|Dipl\\.-Ing|Univ\\.-Prof)\\.?[ \\t]+(?:(?:med|jur|phil|techn|rer\\.[ \\t]?nat)\\.[ \\t]+)?${TITLES}(${NAME_WORD}(?:[ \\t]${NAME_WORD}){1,2})`, 'gu'),
      'PERSON',
      1,
    ),
    // Relationship and party cues: "Ihr Kind Emil", "Ihre Tochter Lea", "die klagende Partei Daniel Haddad"
    ...collect(
      text,
      new RegExp(
        `(?:Ihr(?:e|es|em|en|er)?[ \\t]+(?:Kind(?:es)?|Sohn(?:es)?|Tochter|Ehefrau|Ehemann|Ehegatt(?:e|in|en)|Partner(?:in)?|Lebensgefährt(?:e|in)|Mitbewohner(?:in)?|Enkel(?:in|kind)?)|(?:klagende|beklagte|betreibende|verpflichtete|antragstellende)[ \\t]+Partei)[ \\t,]+(?:(?:Frau|Herrn?)[ \\t]+)?${TITLES}${nameGroup}`,
        'gu',
      ),
      'PERSON',
      1,
    ),
    // Signatures: "i.A. Thomas Gruber", "i.V. Dr. Anna Berger", "gez. Maria Huber"
    ...collect(text, new RegExp(`(?:i\\.[ \\t]?A\\.|i\\.[ \\t]?V\\.|gez\\.)[ \\t]+${TITLES}${nameGroup}`, 'gu'), 'PERSON', 1),
    ...collect(
      text,
      new RegExp(`(?:Name|Vorname|Nachname|Familienname|Sachbearbeiter(?:in)?|Bearbeiter(?:in)?|Ansprechpartner(?:in)?|Referent(?:in)?|Empfänger(?:in)?|Kontoinhaber(?:in)?|Antragsteller(?:in)?|Versicherte[rn]?|Beschuldigte[rn]?|Zulassungsbesitzer(?:in)?)[ \\t]*:[ \\t]*${TITLES}${nameGroup}`, 'gu'),
      'PERSON',
      1,
    ),
  ];
}

/* ---------------------------------------------------------------- entry */

const NOT_A_FIRST_NAME = new Set(['Frau', 'Herr', 'Herrn', 'Sehr', 'Liebe', 'Lieber', 'Hallo', 'Familie', 'An', 'Dr', 'Mag', 'Prof']);

/**
 * A surname found through a salutation ("Sehr geehrte Frau Raghunathan")
 * also appears with the first name elsewhere ("Priya Raghunathan"). Redact
 * the full name there, so no first name is left next to a placeholder.
 */
export function expandFullNames(text: string, names: readonly Detection[]): Detection[] {
  const surnames = new Set(names.filter((d) => d.kind === 'PERSON' && !/\s/.test(d.text)).map((d) => d.text));
  const out: Detection[] = [];
  for (const surname of surnames) {
    // Only where the line holds nothing but the name (address blocks,
    // signatures): German capitalises every noun, so "Ihr Sohn Emil" must not
    // turn "Sohn" into a first name.
    const re = new RegExp(`^[ \\t]*((${NAME_WORD})[ \\t]+${escapeRegex(surname)})(?=[ \\t]*$)`, 'gmu');
    for (const m of text.matchAll(re)) {
      const span = groupSpan(m, 1);
      if (!span || NOT_A_FIRST_NAME.has(m[2] ?? '')) continue;
      out.push(detection(text, span[0], span[1], 'PERSON'));
    }
  }
  return out;
}

/** Runs every rule detector. Overlaps are resolved later by the redactor. */
export function detectWithRules(text: string): Detection[] {
  const names = detectStructuralNames(text);
  return [
    ...detectIbans(text),
    ...detectLabelledIdentifiers(text),
    ...detectNationalIds(text),
    ...detectContacts(text),
    ...detectAddresses(text),
    ...detectDatesOfBirth(text),
    ...names,
    ...expandFullNames(text, names),
  ];
}

/** Kinds that must never appear in a cloud payload. Used by the send gate. */
export const HIGH_RISK_KINDS: ReadonlySet<EntityKind> = new Set<EntityKind>([
  'IBAN', 'EMAIL', 'PHONE', 'TAX_ID', 'SOCIAL_SECURITY', 'DATE_OF_BIRTH',
]);
