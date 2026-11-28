# Devpost submission draft

## Inspiration
Every month, people in Austria and Germany receive letters they cannot fully read: tax requests, fines, insurance reminders. Each has a deadline, and each is full of the most sensitive data they own. Asking a chatbot means uploading all of it. We wanted the understanding without the exposure.

## What it does
BriefSafe reads a photo of a German official letter and, before anything is sent, gives a quick look: what kind of letter it is, how urgent, and the next deadline. It removes names, addresses, IBANs, tax and social security numbers on the device and shows, side by side, what you see and what the cloud will receive. Only then does Gemini in the cloud explain the letter in one of 12 languages and, if you want, draft a formal German reply. Your data is put back into the answer locally. Deadlines are checked against the letter and exported to your calendar, every step is listed in a privacy receipt, and with no network Gemini Nano explains the letter on the device.

## How we built it
- Firebase AI Logic hybrid inference on Web (Chrome): `ONLY_ON_DEVICE` (Gemini Nano) for every step that sees raw text, `ONLY_IN_CLOUD` for the explanation of redacted text, explicit routing for the offline path.
- A rule engine with checksum validation (IBAN mod-97, Austrian SVNR, German Steuer-ID) plus Gemini Nano entity hints constrained by a JSON schema.
- A send gate that re-scans the payload before every cloud call, and a ledger that records the exact payload and its SHA-256.
- A deterministic German date and period parser that grounds every model deadline.
- A placeholder contract that repairs, retries or neutralises any placeholder the cloud model alters.
- An evaluation harness with 400 labelled fictional letters and CI quality gates (100 % of high-risk identifiers protected; 96.9 % of all items with rules alone, as a regression test).
- TypeScript, Vite, Tesseract.js, Firebase Hosting, App Check, installable PWA. Unit tests on Node's built-in runner, CI on GitHub Actions.

## Accomplishments
- The evaluation found real gaps (unlabelled mobile numbers, Jobcenter numbers, names after "Ihr Kind") that unit tests had missed; all fixed and now guarded by CI.
- Five testers used the live app with a sample letter: all five correctly named what the letter wants and the deadline, in a median of 3 minutes, and rated their trust that their data stayed private at 4.6/5. Aljihan said "It would be better if the deadline stood out a bit more", so every result now opens with a "Next deadline" banner. Christo: "The original letter was a bit confusing. With the app, I could understand the important parts without having to read everything." (Small sample, recruited by me, sample letters only; details in docs/USER_STUDY.md.)

## Challenges
- `PREFER_ON_DEVICE` would silently send raw text to the cloud when Nano is missing, so we made routing explicit and fail-closed.
- Small models are unreliable at redaction on their own; rules do the guaranteed part, the model adds hints, and the model can never remove a redaction.
- IBANs printed in groups and followed by "BIC" broke every regex we tried; we walk the exact IBAN length per country instead.
- The first live run found a race: the Send button worked while Gemini Nano was still looking for names, so a name only the model would catch could have reached the cloud. Sending is now locked until the on-device check finishes, with a timeout so a stuck model cannot block the app.
- Models count "binnen zwei Wochen" from today if you let them. The device now parses the letter date and states it in the prompt, and the UI labels such dates *Calculated from the letter* instead of *Found in letter*.

## What we learned
On-device and cloud models are not just fast and slow versions of the same thing. Giving each the job it is suited to, privacy on the device and reasoning in the cloud, made the product possible.

## What's next
Android with Gemini Nano, PDF letters, more reply types, and a directory of free counselling services.

## Built during the submission period
All code in this repository was written during the #BuildHybridAI 2026 submission period.
