/**
 * Synthetic, labelled letters for measuring redaction quality.
 *
 * Every value is invented. Identifiers carry valid check digits so the
 * detectors are tested realistically. Each letter records the exact span of
 * every piece of personal data it contains, which is what makes recall
 * measurable. Some cases are deliberately hard (names only in the body,
 * unlabelled mobile numbers, compact IBANs) so the report shows real limits.
 */
import { germanTaxIdCheckDigit, isValidAustrianSvnr } from '../src/core/checksums.ts';
import type { EntityKind } from '../src/core/types.ts';

export interface LabelledEntity {
  start: number;
  end: number;
  kind: EntityKind;
  text: string;
}

export interface LabelledLetter {
  id: string;
  template: string;
  text: string;
  entities: LabelledEntity[];
}

/* -------------------------------------------------------------- random */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Rng {
  readonly #next: () => number;
  constructor(seed: number) {
    this.#next = mulberry32(seed);
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.#next() * (max - min + 1));
  }
  pick<T>(items: readonly T[]): T {
    const item = items[this.int(0, items.length - 1)];
    if (item === undefined) throw new Error('empty pool');
    return item;
  }
  digits(n: number): string {
    let s = '';
    for (let i = 0; i < n; i++) s += String(this.int(0, 9));
    return s;
  }
  chance(p: number): boolean {
    return this.#next() < p;
  }
}

/* --------------------------------------------------------------- pools */

const FIRST = ['Ayşe', 'Mehmet', 'Olena', 'Taras', 'Arjun', 'Priya', 'Fatima', 'Omar', 'Łukasz', 'Agnieszka', 'Đorđe', 'Ivana', 'Ioana', 'Mihai', 'Lena', 'Jonas', 'Sophie', 'Lukas', 'Amira', 'Daniel', 'Nguyễn', 'Wei', 'Sara', 'Elif'];
const LAST = ['Yılmaz', 'Kaya', 'Kovalenko', 'Shevchenko', 'Menon', 'Nair', 'Haddad', 'Al-Hassan', 'Nowak', 'Wiśniewska', 'Petrović', 'Jovanović', 'Popescu', 'Ionescu', 'Gruber', 'Huber', 'Wagner', 'Bauer', 'Schmidt', 'Müller', 'Tran', 'Zhang', 'Hosseini', 'Demir'];
const CHILD = ['Emil', 'Mia', 'Noah', 'Lea', 'Yusuf', 'Zeynep', 'Maksym', 'Anika'];
const STREET_COMPOUND = ['Mariannengasse', 'Heiglhofstraße', 'Bahnhofstraße', 'Lindengasse', 'Schillerplatz', 'Ringstraße', 'Waagplatz', 'Kirchweg', 'Rosentaler Straße', 'Völkermarkter Ring'];
const STREET_SEPARATE = ['Neuer Platz', 'Alter Markt', 'Am Graben', 'Obere Gasse', 'Untere Zeile'];
const CITIES_AT: ReadonlyArray<readonly [string, string]> = [['9020', 'Klagenfurt am Wörthersee'], ['1100', 'Wien'], ['8010', 'Graz'], ['4020', 'Linz'], ['5020', 'Salzburg'], ['6020', 'Innsbruck']];
const CITIES_DE: ReadonlyArray<readonly [string, string]> = [['80805', 'München'], ['10115', 'Berlin'], ['50667', 'Köln'], ['20095', 'Hamburg'], ['70173', 'Stuttgart'], ['04109', 'Leipzig']];
const STAFF = ['Mag. Petra Hollmann', 'Thomas Gruber', 'Dr. Andrea Steiner', 'Markus Lechner', 'Julia Brandl'];

/* ---------------------------------------------------------- generators */

function ibanCheck(country: string, bban: string): string {
  const rearranged = bban + country + '00';
  let remainder = 0;
  for (const ch of rearranged) {
    const value = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of value) remainder = (remainder * 10 + Number(d)) % 97;
  }
  return String(98 - remainder).padStart(2, '0');
}

function iban(r: Rng, country: 'AT' | 'DE', spaced: boolean): string {
  const bban = country === 'AT' ? r.digits(16) : r.digits(18);
  const raw = country + ibanCheck(country, bban) + bban;
  return spaced ? raw.replace(/(.{4})/g, '$1 ').trim() : raw;
}

function svnr(r: Rng): string {
  for (;;) {
    const serial = String(r.int(100, 999));
    const birth = `${String(r.int(1, 28)).padStart(2, '0')}${String(r.int(1, 12)).padStart(2, '0')}${String(r.int(50, 99))}`;
    for (let c = 0; c <= 9; c++) {
      const candidate = `${serial}${c}${birth}`;
      if (isValidAustrianSvnr(candidate)) return `${serial}${c} ${birth}`;
    }
  }
}

function taxId(r: Rng): string {
  const first = String(r.int(1, 9)) + r.digits(9);
  return first + String(germanTaxIdCheckDigit(first));
}

function date(r: Rng, year: number): string {
  return `${String(r.int(1, 28)).padStart(2, '0')}.${String(r.int(1, 12)).padStart(2, '0')}.${year}`;
}

/* ------------------------------------------------------------- builder */

class LetterBuilder {
  text = '';
  readonly entities: LabelledEntity[] = [];
  t(s: string): this {
    this.text += s;
    return this;
  }
  pii(kind: EntityKind, value: string): this {
    this.entities.push({ start: this.text.length, end: this.text.length + value.length, kind, text: value });
    this.text += value;
    return this;
  }
}

interface Person {
  first: string;
  last: string;
  street: string;
  postcode: string;
  city: string;
  country: 'AT' | 'DE';
}

function person(r: Rng, country: 'AT' | 'DE'): Person {
  const [postcode, city] = r.pick(country === 'AT' ? CITIES_AT : CITIES_DE);
  const street = r.chance(0.7)
    ? `${r.pick(STREET_COMPOUND)} ${r.int(1, 120)}${r.chance(0.3) ? `/${r.int(1, 20)}` : ''}`
    : `${r.pick(STREET_SEPARATE)} ${r.int(1, 40)}`;
  return { first: r.pick(FIRST), last: r.pick(LAST), street, postcode, city, country };
}

function addressBlock(b: LetterBuilder, p: Person, r: Rng): void {
  const female = r.chance(0.5);
  b.t(female ? 'Frau\n' : 'Herrn\n').pii('PERSON', `${p.first} ${p.last}`).t('\n').pii('ADDRESS', p.street).t('\n').pii('POSTCODE_CITY', `${p.postcode} ${p.city}`).t('\n\n');
}

function salutation(b: LetterBuilder, p: Person, r: Rng): void {
  const female = r.chance(0.5);
  b.t(`Sehr geehrte${female ? '' : 'r'} ${female ? 'Frau' : 'Herr'} `).pii('PERSON', p.last).t(',\n\n');
}

/* ------------------------------------------------------------ templates */

type Template = (r: Rng) => LetterBuilder;

const TEMPLATES: Record<string, Template> = {
  tax_request(r) {
    const p = person(r, 'AT');
    const b = new LetterBuilder().t('Finanzamt Musterstadt\nNeuer Platz 1, 9020 Musterstadt\n\n');
    addressBlock(b, p, r);
    b.t(`Musterstadt, ${date(r, 2026)}\n\nSteuernummer: `).pii('TAX_ID', `${r.int(10, 99)} ${r.int(100, 999)}/${r.digits(4)}`);
    b.t('\nSozialversicherungsnummer: ').pii('SOCIAL_SECURITY', svnr(r)).t('\n\n');
    salutation(b, p, r);
    b.t('wir ersuchen Sie, die Belege zur Arbeitnehmerveranlagung bis spätestens 15.12.2026 nachzureichen.\n');
    b.t('Bei Fragen erreichen Sie uns unter Tel.: ').pii('PHONE', `0463 ${r.int(1000, 9999)}-${r.int(100, 9999)}`).t('.\n\nMit freundlichen Grüßen\ni.A. ').pii('PERSON', r.pick(STAFF).replace(/^(Mag\.|Dr\.) /, '')).t('\n');
    return b;
  },
  parking_fine(r) {
    const p = person(r, 'AT');
    const b = new LetterBuilder().t('Magistrat der Stadt Musterstadt\nStrafamt\n\n');
    addressBlock(b, p, r);
    b.t(`Musterstadt, am ${date(r, 2026)}\n\nZahl: `).pii('REFERENCE', `STR-2026/${r.digits(6)}`).t('\nKennzeichen: ').pii('REFERENCE', `K-${r.int(100, 999)} ${r.pick(['AB', 'XY', 'MK', 'T'])}`).t('\n\nSTRAFVERFÜGUNG\n\n');
    b.t('Sie haben das Fahrzeug in einer Kurzparkzone abgestellt. Geldstrafe: EUR 60,00. Bitte zahlen Sie binnen zwei Wochen auf das Konto IBAN ').pii('IBAN', iban(r, 'AT', true)).t(' BIC BKAUATWW.\n');
    b.t('Gegen diese Strafverfügung können Sie innerhalb von zwei Wochen Einspruch erheben.\n\nFür den Bürgermeister\ni.A. ').pii('PERSON', 'Thomas Gruber').t('\n');
    return b;
  },
  utility_reminder(r) {
    const p = person(r, 'DE');
    const b = new LetterBuilder().t('Stadtwerke Musterstadt GmbH · Postfach 1180 · D-80805 Musterstadt\n\n');
    addressBlock(b, p, r);
    b.t(`Datum: ${date(r, 2026)}\nKundennummer: `).pii('REFERENCE', `${r.digits(4)} ${r.digits(5)}`).t('\n\nZahlungserinnerung\n\n');
    salutation(b, p, r);
    b.t('bitte überweisen Sie 86,00 € innerhalb von 14 Tagen auf unser Konto ').pii('IBAN', iban(r, 'DE', r.chance(0.6))).t('.\n');
    b.t('Ihre Steuer-ID ').pii('TAX_ID', taxId(r)).t(' ist bei uns hinterlegt.\nBei Fragen: ').pii('EMAIL', `${p.first.toLowerCase().replace(/[^a-z]/g, 'x')}.${p.last.toLowerCase().replace(/[^a-z]/g, 'x')}@mail.example`).t(' oder ').pii('PHONE', `+49 89 ${r.int(100, 999)} ${r.digits(4)}`).t('.\n');
    return b;
  },
  health_insurance(r) {
    const p = person(r, 'AT');
    const b = new LetterBuilder().t('Österreichische Muster-Gesundheitskasse\n\n');
    addressBlock(b, p, r);
    b.t(`Musterstadt, ${date(r, 2026)}\n\nVersicherungsnummer: `).pii('SOCIAL_SECURITY', svnr(r)).t('\nGeburtsdatum: ').pii('DATE_OF_BIRTH', date(r, r.int(1960, 2004))).t('\n\n');
    salutation(b, p, r);
    b.t('für die Mitversicherung Ihres Kindes ').pii('PERSON', r.pick(CHILD)).t(' benötigen wir eine Geburtsurkunde. Bitte senden Sie diese bis 20.12.2026.\n');
    b.t('Rückfragen bitte an Herrn ').pii('PERSON', 'Markus Lechner').t(', Tel. ').pii('PHONE', `+43 5 0766-${r.digits(6)}`).t('.\n');
    return b;
  },
  rent_increase(r) {
    const p = person(r, 'DE');
    const b = new LetterBuilder().t('Muster Hausverwaltung GmbH\n\n');
    addressBlock(b, p, r);
    b.t(`Datum: ${date(r, 2026)}\nVertragsnummer: `).pii('REFERENCE', `MV-${r.digits(5)}-${r.digits(2)}`).t('\n\n');
    salutation(b, p, r);
    b.t('für Ihre Wohnung in der ').pii('ADDRESS', p.street).t(' erhöht sich die Miete ab 01.02.2027 um 4,5 %.\n');
    b.t('Ihre Mitbewohnerin, Frau ').pii('PERSON', `${r.pick(FIRST)} ${r.pick(LAST)}`).t(', erhält eine Kopie.\n');
    // Uncued name again (a caretaker named without "Herr"/"Frau").
    b.t('Die Schlüssel übergibt Hausmeister ').pii('PERSON', `${r.pick(FIRST)} ${r.pick(LAST)}`).t('.\n');
    b.t('Bitte bestätigen Sie innerhalb eines Monats. Handy des Hausmeisters: ').pii('PHONE', `0171 ${r.digits(7)}`).t('\n');
    return b;
  },
  school_notice(r) {
    const p = person(r, 'AT');
    const child = r.pick(CHILD);
    const b = new LetterBuilder().t('Volksschule Musterstadt\n\n');
    addressBlock(b, p, r);
    b.t(`Musterstadt, ${date(r, 2026)}\n\n`);
    salutation(b, p, r);
    b.t('Ihr Kind ').pii('PERSON', child).t(' hat in diesem Monat mehrmals gefehlt. Bitte melden Sie sich bis 10.12.2026 bei der Direktion.\n');
    b.t(`Wir bitten Sie, `).pii('PERSON', child).t(' entschuldigen zu lassen. Mobil erreichbar unter ').pii('PHONE', `0664 ${r.digits(7)}`).t('.\n');
    return b;
  },
  job_centre(r) {
    const p = person(r, 'DE');
    const b = new LetterBuilder().t('Jobcenter Musterstadt\n\n');
    addressBlock(b, p, r);
    b.t(`Datum: ${date(r, 2026)}\nKundennummer: `).pii('REFERENCE', `${r.int(100, 999)}D${r.digits(6)}`).t('\nBG-Nummer: ');
    b.pii('REFERENCE', `${r.digits(5)}BG${r.digits(7)}`).t('\n\nEinladung\n\n');
    salutation(b, p, r);
    b.t('bitte kommen Sie am 08.12.2026 um 9:30 Uhr zu einem Gespräch. Bringen Sie Ihren Ausweis mit (Ausweisnummer ').pii('REFERENCE', `L01X${r.digits(5)}`).t(').\n');
    // Uncued name in running text: a known gap of the rule engine, kept on purpose.
    b.t('Ihre Ansprechpartnerin ist ').pii('PERSON', `${r.pick(FIRST)} ${r.pick(LAST)}`).t('.\n');
    b.t('Bei Verhinderung schreiben Sie an ').pii('EMAIL', `${p.last.toLowerCase().replace(/[^a-z]/g, 'x')}${r.int(1, 99)}@post.example`).t('.\n');
    return b;
  },
  payment_order(r) {
    const p = person(r, 'AT');
    const b = new LetterBuilder().t('Bezirksgericht Musterstadt\n\n');
    addressBlock(b, p, r);
    b.t(`Musterstadt, ${date(r, 2026)}\n\nGeschäftszahl: `).pii('REFERENCE', `${r.int(1, 30)} C ${r.int(100, 999)}/26${r.pick(['a', 'k', 'm'])}`).t('\n\nZahlungsbefehl\n\n');
    b.t('Die klagende Partei ').pii('PERSON', `${r.pick(FIRST)} ${r.pick(LAST)}`).t(' fordert EUR 1.240,00.\n');
    b.t('Sie können binnen vier Wochen Einspruch erheben. Geboren am ').pii('DATE_OF_BIRTH', date(r, r.int(1960, 2004))).t('.\n');
    b.t('Zahlung auf ').pii('IBAN', iban(r, 'AT', r.chance(0.5))).t('.\n');
    return b;
  },
};

export const TEMPLATE_NAMES = Object.keys(TEMPLATES);

export function generateLetters(count: number, seed = 20261125): LabelledLetter[] {
  const r = new Rng(seed);
  const names = TEMPLATE_NAMES;
  const letters: LabelledLetter[] = [];
  for (let i = 0; i < count; i++) {
    const template = names[i % names.length] ?? 'tax_request';
    const build = TEMPLATES[template];
    if (!build) continue;
    const b = build(r);
    letters.push({ id: `${template}-${String(i).padStart(3, '0')}`, template, text: b.text, entities: b.entities });
  }
  return letters;
}
