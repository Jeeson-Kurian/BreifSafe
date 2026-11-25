# Devpost submission draft

## Inspiration
Every month, people in Austria and Germany receive letters they cannot fully read: tax requests, fines, insurance reminders. Each has a deadline, and each is full of the most sensitive data they own. Asking a chatbot means uploading all of it. We wanted the understanding without the exposure.

## What it does
BriefSafe reads a photo of a German official letter, removes names, addresses, IBANs, tax and social security numbers on the device, and only then asks Gemini in the cloud to explain it in one of 12 languages. Your data is put back into the answer locally. Deadlines are checked against the letter, exported to your calendar, and every step is shown in a privacy ledger. Offline, Gemini Nano explains the letter on the device.

## How we built it
- Firebase AI Logic hybrid inference on Web (Chrome): `ONLY_ON_DEVICE` (Gemini Nano) for every step that sees raw text, `ONLY_IN_CLOUD` for the explanation of redacted text, explicit routing for the offline path.
- A rule engine with checksum validation (IBAN mod-97, Austrian SVNR, German Steuer-ID) plus Gemini Nano entity hints constrained by a JSON schema.
- A send gate that re-scans the payload before every cloud call, and a ledger that records the exact payload and its SHA-256.
- A deterministic German date and period parser that grounds every model deadline.
- TypeScript, Vite, Tesseract.js, Firebase Hosting, App Check. Unit tests on Node's built-in runner, CI on GitHub Actions.

## Challenges
- `PREFER_ON_DEVICE` would silently send raw text to the cloud when Nano is missing, so we made routing explicit and fail-closed.
- Small models are unreliable at redaction on their own; rules do the guaranteed part, the model adds hints, and the model can never remove a redaction.
- IBANs printed in groups and followed by "BIC" broke every regex we tried; we walk the exact IBAN length per country instead.

## What we learned
On-device and cloud models are not just fast and slow versions of the same thing. Giving each the job it is suited to, privacy on the device and reasoning in the cloud, made the product possible.

## What's next
Android with Gemini Nano, PDF letters, reply drafting, and a directory of free counselling services.

## Built during the submission period
All code in this repository was written during the #BuildHybridAI 2026 submission period.
