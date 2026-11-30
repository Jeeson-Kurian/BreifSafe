# Changelog

## Unreleased (mobile branch)

- Counsellor app for Android and iOS in `mobile/` (Expo SDK 57): on-device text recognition (ML Kit / Apple Vision), optional on-device name model (OpenAI Privacy Filter via ExecuTorch), cloud explanation through Firebase AI Logic with App Check, privacy receipt, in-memory sessions that end when the app is left, screenshots blocked
- `src/core` runs on React Native: no regex depends on the `d` flag, letter classes fall back to explicit ranges where `\p{…}` is missing, the ledger takes an injected SHA-256 function; redactions are byte-identical to before on 400+ generated letters
- The placeholder contract for cloud calls is shared by the web and mobile apps (`src/core/cloud-contract.ts`)
- CI builds a debug-signed Android test APK; each installation creates its own App Check debug token, so no token is built into the app

## 1.1.3 – 2026-11

- "Next deadline" banner at the top of every result, with its source (found, calculated or inferred), after user-test feedback that the deadline should stand out more
- User-test results (5 testers) in docs/USER_STUDY.md, README and the submission draft

## 1.1.2 – 2026-11

Found by a photo test: a fictional letter rendered as a phone photo (tilted, uneven light, blur, JPEG), read with Tesseract and run through the rules (`eval/photo/make_photo.py`):

- Letter type: "Klagenfurt" contains the court cue "klage", so every letter mentioning Klagenfurt was triaged as a court letter with high urgency
- Address blocks where OCR puts a blank line after "Frau" / "Herrn": the full name is now removed (the first name was left next to the placeholder)
- Streets without a street-type ending ("Lakeside-Park B11/3"): the line above the postcode in the recipient block is removed
- Names after an academic title anywhere ("Wahlärztin Dr. Martina Steiner") and after "Sachbearbeiter:", "Ansprechpartnerin:" and similar labels
- Reply signature pre-fill works for these address blocks

The 400-letter evaluation is unchanged (96.9 % of all items, 100 % of high-risk items, 3.3 % over-redaction); its letters do not contain these patterns, which is why the photo test found them.

## 1.1.1 – 2026-11

Fixes from the first live end-to-end run with Firebase AI Logic and Gemini Nano:

- Sending is locked until the on-device name check has finished (it could previously be sent while Gemini Nano was still looking for names); the check now runs before the optional gist and times out after 60 s
- Deadlines counted from a period ("binnen zwei Wochen") are marked "Calculated from the letter" instead of "Found in letter"; the cloud prompt now states the parsed letter date
- The review summary counts only names Gemini Nano added beyond the rules
- Reply drafts get the signature name filled in on the device (pre-filled from the address block, editable)
- Offline results fall back to the rule-based letter type instead of "Unknown sender · Letter"
- Clearer character counts: the ledger total includes the instructions sent with the letter
- Gemini Nano sessions declare their input and output languages (German in, English out)
- Security: the App Check debug token is used only in `npm run dev` and can no longer end up in a production bundle (config reads each variable directly; CI builds with a canary token and fails if it appears in the output)
- Deadline evidence snippets start and end on whole words
- Faster on-device name check (about 2x in live tests, 4–8 s per letter): Gemini Nano no longer re-lists identifiers the rules always remove and focuses on names
- README: live test results, Chrome 148+ (Prompt API on by default, no origin trial), deploy steps

## 1.1.0 – 2026-11

- Quick look: rule-based letter type, urgency and next deadline, plus an on-device Gemini Nano gist
- "You see vs. the cloud sees" split view with linked placeholders
- Placeholder contract: repair, single retry, neutralisation of invented placeholders
- Reply drafting (extension, instalments, question, documents enclosed) with joint redaction of the user's note
- Read-aloud with on-device voices only
- Installable PWA with offline app shell
- Redaction evaluation harness (400 labelled letters) with CI quality gates; found and fixed unlabelled mobile numbers, BG numbers and relationship-cued names
- Privacy receipt download

## 1.0.0 – 2026-11

First public release for #BuildHybridAI 2026.

- On-device OCR (Tesseract.js, optional Gemini Nano multimodal)
- Rule-based PII detection for Austrian and German letters with checksum validation
- Gemini Nano entity hints via Firebase AI Logic `ONLY_ON_DEVICE`
- Review step with highlighted redactions, per-item control and custom terms
- Send gate and privacy ledger with payload hashes
- Cloud explanation via Firebase AI Logic `ONLY_IN_CLOUD` with response schema, 12 output languages
- Deadline grounding and `.ics` export
- Offline explanation with Gemini Nano
