/**
 * Fictional sample letters for demos and tests.
 *
 * All people, numbers and authorities are invented ("Musterstadt" is the
 * German placeholder town). Identifier formats and check digits are valid on
 * purpose, so the detectors are exercised realistically; the IBANs are the
 * published ISO 13616 example numbers.
 */

export interface SampleLetter {
  id: string;
  title: string;
  country: 'AT' | 'DE';
  text: string;
}

export const SAMPLE_LETTERS: readonly SampleLetter[] = [
  {
    id: 'tax-at',
    title: 'Tax office: request for documents (AT)',
    country: 'AT',
    text: `BEISPIELSCHREIBEN – fiktiv, nur zu Demonstrationszwecken

Finanzamt Musterstadt
Dienststelle 72
Neuer Platz 1, 9020 Musterstadt

Herrn
Dipl.-Ing. Arjun Menon
Mariannengasse 14/3
9020 Musterstadt

Musterstadt, 12.11.2026

Steuernummer: 72 418/3302
Sozialversicherungsnummer: 4125 150385
Geschäftszahl: ANV-2025-0049817

Ergänzungsersuchen betreffend Arbeitnehmerveranlagung 2025

Sehr geehrter Herr Menon,

im Zuge der Bearbeitung Ihrer Erklärung zur Arbeitnehmerveranlagung 2025 ersuchen wir Sie, die folgenden Unterlagen nachzureichen:

1. Belege über die geltend gemachten Werbungskosten (Fortbildungskosten in Höhe von EUR 1.240,00)
2. Bestätigung des Arbeitgebers über die Tätigkeit im Homeoffice
3. Nachweis über die Unterhaltszahlungen an Ihre Eltern in Indien

Bitte übermitteln Sie die Unterlagen bis spätestens 10.12.2026 über FinanzOnline oder per Post an die oben angeführte Adresse.

Werden die Unterlagen nicht fristgerecht vorgelegt, können die beantragten Beträge bei der Veranlagung nicht berücksichtigt werden.

Für Rückfragen erreichen Sie Ihre Sachbearbeiterin, Frau Mag. Petra Hollmann, unter Tel.: 0463 5050-2741 oder per E-Mail an p.hollmann@finanzamt-musterstadt.example.

Mit freundlichen Grüßen
Für den Vorstand
Mag. Petra Hollmann`,
  },
  {
    id: 'fine-at',
    title: 'Municipality: parking fine (AT)',
    country: 'AT',
    text: `BEISPIELSCHREIBEN – fiktiv, nur zu Demonstrationszwecken

Magistrat der Stadt Musterstadt
Abteilung Strafamt
Rathausplatz 3, 9020 Musterstadt

Frau
Ayşe Yılmaz
Heiglhofstraße 70
9020 Musterstadt

Musterstadt, am 18. November 2026

Zahl: STR-2026/118420
Kennzeichen: K-482 AB

STRAFVERFÜGUNG

Sie haben am 02.11.2026 um 14:35 Uhr in Musterstadt, Bahnhofstraße 21, das Kraftfahrzeug mit dem Kennzeichen K-482 AB in einer gebührenpflichtigen Kurzparkzone abgestellt, ohne die Parkgebühr entrichtet zu haben.

Sie haben dadurch eine Verwaltungsübertretung begangen. Gemäß der Parkgebührenverordnung wird über Sie eine Geldstrafe von EUR 60,00 verhängt. Im Fall der Uneinbringlichkeit tritt an deren Stelle eine Ersatzfreiheitsstrafe von 12 Stunden.

Zahlung: Bitte überweisen Sie den Betrag binnen zwei Wochen auf das Konto IBAN AT61 1904 3002 3457 3201 BIC BKAUATWW, Verwendungszweck: STR-2026/118420.

Rechtsmittelbelehrung:
Sie haben das Recht, gegen diese Strafverfügung innerhalb von zwei Wochen nach Zustellung schriftlich Einspruch zu erheben. Der Einspruch ist bei der oben angeführten Behörde einzubringen. Wird kein Einspruch erhoben, wird die Strafverfügung rechtskräftig.

Für den Bürgermeister
i.A. Thomas Gruber`,
  },
  {
    id: 'utility-de',
    title: 'Utility company: payment reminder (DE)',
    country: 'DE',
    text: `BEISPIELSCHREIBEN – fiktiv, nur zu Demonstrationszwecken

Stadtwerke Musterstadt GmbH · Postfach 1180 · D-80805 Musterstadt

Frau
Olena Kovalenko
Am Alten Markt 4
80805 Musterstadt

Datum: 20.11.2026
Kundennummer: 7700 41258
Vertragsnummer: STR-55120-08

Zahlungserinnerung

Sehr geehrte Frau Kovalenko,

bei der Durchsicht unserer Buchhaltung haben wir festgestellt, dass der Abschlag für Strom für den Monat Oktober 2026 in Höhe von 86,00 € noch nicht bei uns eingegangen ist.

Sicherlich handelt es sich um ein Versehen. Bitte überweisen Sie den offenen Betrag innerhalb von 14 Tagen auf unser Konto DE89 3704 0044 0532 0130 00 unter Angabe Ihrer Kundennummer.

Sollte die Zahlung bis zum 04.12.2026 nicht eingehen, müssen wir Ihnen Mahngebühren in Höhe von 2,50 € berechnen. Bei weiterem Zahlungsverzug behalten wir uns vor, die Versorgung nach den gesetzlichen Bestimmungen einzustellen.

Ihre Steuer-ID 57402196836 haben wir für die Ausstellung der Jahresrechnung gespeichert. Ihr Geburtsdatum (geb. 03.07.1994) wurde aus dem Vertrag übernommen.

Bei Fragen erreichen Sie uns unter +49 89 4471 2200 oder service@stadtwerke-musterstadt.example.

Mit freundlichen Grüßen
Ihr Kundenservice`,
  },
];
