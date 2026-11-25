# Prompts for Gemini and Nano Banana

Use these to produce the visual assets and the independent test set. Keep product screenshots real: generated images are for branding and illustration only.

## 1. Independent test letters (Gemini)

Generates fictional letters the detectors were *not* written against. Save the answer as `eval/external/<name>.json` (an array is fine), then run `npm run eval`.

```
Write 5 realistic but entirely fictional official letters in German, as they are sent in Austria or Germany:
one each from a tax office, a health insurer, a landlord, a school, and a debt collection agency.
Vary the layout: some with an address block, some with the name only in the text, some with a table of numbers.
Include personal data in natural places: full names (also of children or other family members), street addresses,
postcodes and cities, IBANs, phone numbers (landline and mobile), e-mail addresses, dates of birth,
tax or social security numbers, customer/contract/case numbers, licence plates.
Use invented values only. Do not reuse "Musterstadt".

Return a JSON array. Each element: {"id": string, "text": string, "entities": [{"text": string, "kind": KIND}]}
where KIND is one of PERSON, ADDRESS, POSTCODE_CITY, IBAN, BIC, EMAIL, PHONE, TAX_ID, SOCIAL_SECURITY,
REFERENCE, DATE_OF_BIRTH. List every personal-data item exactly as it appears in "text".
```

Check a few by hand: the `text` of each entity must occur verbatim in the letter, otherwise it is not counted.

## 2. Logo (Nano Banana)

```
Flat vector app icon, square with rounded corners, deep teal background (#0f3d3e).
A cream envelope seen from the front; a small warm-yellow shield (#ffe08a) with a check mark overlaps its lower right.
Minimal, geometric, no text, no gradients, crisp at 64 px. Centered with generous padding.
```

## 3. Devpost thumbnail, 3:2 (Nano Banana)

```
Clean editorial illustration, 3:2. Left half: a German official letter on a desk, with names and numbers
highlighted in soft yellow. Right half: the same letter as a glowing outline on a cloud, where the highlighted
parts are replaced by small blue tags like [NAME] and [IBAN]. A thin vertical line between the halves labelled
"your device" and "the cloud". Teal, cream and soft yellow palette, lots of white space, no logos, no real text
except the two labels.
```

## 4. Video title cards (Nano Banana)

```
Minimal title card, 16:9, deep teal background, large cream sans-serif text "<TEXT>", small shield-envelope icon
in the corner, subtle paper texture. No other elements.
```

Texts: "Two weeks to understand a letter you can't read", "Your identity stays on your device", "The cloud only sees placeholders", "Understand. Then act."

## 5. Narration and subtitles (Gemini)

```
Here is the script of a 2:50 product demo. Rewrite it as natural spoken English for a calm voice-over,
keeping each line within the given time slot. Then give SRT subtitles in English, German and Turkish.
<paste docs/DEMO.md table>
```
