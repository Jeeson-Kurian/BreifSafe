import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { germanTaxIdCheckDigit, isValidAustrianSvnr, isValidGermanTaxId, isValidIban } from '../src/core/checksums.ts';
import {
  detectAddresses,
  detectContacts,
  detectDatesOfBirth,
  detectIbans,
  detectLabelledIdentifiers,
  detectNationalIds,
  detectStructuralNames,
} from '../src/core/detectors.ts';

const texts = (ds: Array<{ text: string }>) => ds.map((d) => d.text);

describe('checksums', () => {
  it('validates IBANs with mod-97', () => {
    assert.equal(isValidIban('AT611904300234573201'), true);
    assert.equal(isValidIban('DE89370400440532013000'), true);
    assert.equal(isValidIban('AT611904300234573202'), false, 'wrong check digits');
    assert.equal(isValidIban('AT61190430023457320'), false, 'wrong length');
    assert.equal(isValidIban('XX611904300234573201'), false, 'unknown country');
  });

  it('validates Austrian social security numbers', () => {
    assert.equal(isValidAustrianSvnr('1238 010190'), true);
    assert.equal(isValidAustrianSvnr('4125150385'), true);
    assert.equal(isValidAustrianSvnr('4127150385'), false);
    assert.equal(isValidAustrianSvnr('0125150385'), false, 'cannot start with 0');
  });

  it('validates German tax IDs (ISO 7064 MOD 11,10)', () => {
    assert.equal(germanTaxIdCheckDigit('5740219683'), 6);
    assert.equal(isValidGermanTaxId('57402196836'), true);
    assert.equal(isValidGermanTaxId('57 402 196 836'), true);
    assert.equal(isValidGermanTaxId('57402196837'), false);
  });
});

describe('IBAN detection', () => {
  it('stops exactly at the IBAN length even when "BIC" follows', () => {
    const text = 'Konto IBAN AT61 1904 3002 3457 3201 BIC BKAUATWW, danke';
    assert.deepEqual(texts(detectIbans(text)), ['AT61 1904 3002 3457 3201']);
  });

  it('finds compact and spaced German IBANs', () => {
    assert.deepEqual(texts(detectIbans('DE89370400440532013000.')), ['DE89370400440532013000']);
    assert.deepEqual(texts(detectIbans('auf DE89 3704 0044 0532 0130 00 unter')), ['DE89 3704 0044 0532 0130 00']);
  });

  it('ignores strings that only look like IBANs', () => {
    assert.deepEqual(detectIbans('Bescheid AT12 2025 vom Finanzamt'), []);
  });
});

describe('labelled identifiers', () => {
  it('redacts the value and keeps the label', () => {
    const found = detectLabelledIdentifiers('Kundennummer: 7700 41258\nVertragsnummer: STR-55120-08');
    assert.deepEqual(texts(found), ['7700 41258', 'STR-55120-08']);
    assert.ok(found.every((d) => d.kind === 'REFERENCE'));
  });

  it('stops at the first word without digits', () => {
    assert.deepEqual(texts(detectLabelledIdentifiers('Aktenzeichen 4 K 118/26 vom 3.11.')), ['4 K 118/26']);
    assert.deepEqual(texts(detectLabelledIdentifiers('Geschäftszahl: ANV-2025-0049817 betreffend')), ['ANV-2025-0049817']);
  });

  it('keeps short suffixes such as licence plate letters', () => {
    assert.deepEqual(texts(detectLabelledIdentifiers('Kennzeichen: K-482 AB')), ['K-482 AB']);
  });

  it('classifies tax numbers and BICs', () => {
    const found = detectLabelledIdentifiers('Steuernummer: 72 418/3302, BIC: BKAUATWW');
    assert.deepEqual(found.map((d) => [d.kind, d.text]).sort(), [['BIC', 'BKAUATWW'], ['TAX_ID', '72 418/3302']]);
  });

  it('does not treat words that merely start with a label as labels', () => {
    assert.deepEqual(detectLabelledIdentifiers('Zahlungsfrist 14 Tage'), []);
  });
});

describe('unlabelled national IDs', () => {
  it('finds valid Steuer-IDs and SVNRs but not random numbers', () => {
    const found = detectNationalIds('ID 57402196836, SVNR 4125 150385, Betrag 12345678901, Summe 1.234,56');
    assert.deepEqual(found.map((d) => d.kind).sort(), ['SOCIAL_SECURITY', 'TAX_ID']);
  });
});

describe('contacts', () => {
  it('finds e-mail addresses and phone numbers', () => {
    const text = 'Tel.: 0463 5050-2741 oder +49 89 4471 2200, Mail an p.hollmann@amt.example.';
    assert.deepEqual(texts(detectContacts(text)).sort(), ['+49 89 4471 2200', '0463 5050-2741', 'p.hollmann@amt.example'].sort());
  });

  it('does not mistake amounts or dates for phone numbers', () => {
    assert.deepEqual(detectContacts('Betrag EUR 1.240,00 bis 10.12.2026'), []);
  });
});

describe('addresses', () => {
  it('finds compound and separate street names', () => {
    const text = 'Mariannengasse 14/3\nNeuer Platz 1\nAm Alten Markt 4\nBahnhofstr. 12';
    assert.deepEqual(texts(detectAddresses(text)), ['Mariannengasse 14/3', 'Bahnhofstr. 12', 'Neuer Platz 1', 'Am Alten Markt 4']);
  });

  it('finds postcode and city at line start or after a separator', () => {
    const text = 'Neuer Platz 1, 9020 Klagenfurt am Wörthersee\nGmbH · D-80805 München\n80805 München';
    assert.deepEqual(
      texts(detectAddresses(text)).filter((t) => /\d{4}/.test(t)),
      ['9020 Klagenfurt am Wörthersee', 'D-80805 München', '80805 München'],
    );
  });

  it('does not redact amounts followed by a capitalised word', () => {
    assert.deepEqual(detectAddresses('Sie zahlen 1200 Euro bis 2026 Ende'), []);
  });
});

describe('names and dates of birth', () => {
  it('finds names in salutations, address blocks, mid-text and signatures', () => {
    const text = 'Herrn\nDipl.-Ing. Arjun Menon\n\nSehr geehrter Herr Menon,\nwenden Sie sich an Frau Mag. Petra Hollmann.\ni.A. Thomas Gruber';
    const unique = [...new Set(texts(detectStructuralNames(text)))].sort();
    assert.deepEqual(unique, ['Arjun Menon', 'Menon', 'Petra Hollmann', 'Thomas Gruber']);
  });

  it('keeps names with non-German letters whole', () => {
    assert.deepEqual(texts(detectStructuralNames('Frau\nAyşe Yılmaz\n')), ['Ayşe Yılmaz']);
  });

  it('ignores "Sehr geehrte Damen und Herren"', () => {
    assert.deepEqual(detectStructuralNames('Sehr geehrte Damen und Herren,'), []);
  });

  it('finds dates of birth but not other dates', () => {
    assert.deepEqual(texts(detectDatesOfBirth('geb. 03.07.1994, Bescheid vom 12.11.2026')), ['03.07.1994']);
    assert.deepEqual(texts(detectDatesOfBirth('Geburtsdatum: 1.2.1997')), ['1.2.1997']);
  });
});

describe('patterns found by the evaluation harness', () => {
  it('finds unlabelled Austrian and German mobile numbers but not landlines or amounts', () => {
    assert.deepEqual(texts(detectContacts('Mobil erreichbar unter 0664 1234567, Handy des Hausmeisters 0171 2345678.')), ['0664 1234567', '0171 2345678']);
    assert.deepEqual(detectContacts('Betrag 0,664 und Zimmer 0463'), []);
  });

  it('finds names introduced by relationship or party cues', () => {
    const text = 'Ihr Kind Emil fehlte. Ihre Tochter Lea Huber auch. Die klagende Partei Daniel Haddad fordert …';
    assert.deepEqual(texts(detectStructuralNames(text)), ['Emil', 'Lea Huber', 'Daniel Haddad']);
  });

  it('does not treat a lower-case word after a cue as a name', () => {
    assert.deepEqual(detectStructuralNames('Ihr Kind hat gefehlt.'), []);
  });

  it('reads Jobcenter BG numbers', () => {
    assert.deepEqual(texts(detectLabelledIdentifiers('BG-Nummer: 48463BG0445371')), ['48463BG0445371']);
  });
});
