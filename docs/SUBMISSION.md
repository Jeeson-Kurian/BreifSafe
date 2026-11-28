# Devpost submission draft

## Inspiration
I run a German language institute and I'm doing my master's in AI and Cybersecurity in Austria, so I see this from both sides: how hard formal German is for newcomers, and how risky it is to paste personal data into AI tools. About one in five people living in Austria isn't an Austrian citizen, and we all get official letters: tax requests, fines, insurance reminders. The German is formal, there is always a deadline, and missing it costs money. So people panic and paste the whole letter into a chatbot, with their name, address, IBAN and tax number, even though they know it isn't a good idea. I wanted the explanation without handing over the data.

## What it does
BriefSafe reads a photo of a German official letter and, before anything is sent, gives a quick look: what kind of letter it is, how urgent, and the next deadline. It removes names, addresses, IBANs, tax and social security numbers on the device and shows, side by side, what you see and what the cloud will receive. Only then does Gemini in the cloud explain the letter in one of 12 languages and, if you want, draft a formal German reply. Your data is put back into the answer locally. Deadlines are checked against the letter and exported to your calendar, every step is listed in a privacy receipt, and with no network Gemini Nano explains the letter on the device.

## How I built it
- Firebase AI Logic hybrid inference on Web (Chrome): `ONLY_ON_DEVICE` (Gemini Nano) for every step that sees raw text, `ONLY_IN_CLOUD` for the explanation of redacted text, explicit routing for the offline path.
- A rule engine with checksum validation (IBAN mod-97, Austrian SVNR, German Steuer-ID) plus Gemini Nano entity hints constrained by a JSON schema.
- A send gate that re-scans the payload before every cloud call, and a ledger that records the exact payload and its SHA-256.
- A German date and period parser that checks every deadline the model returns.
- A placeholder contract that repairs, retries or neutralises any placeholder the cloud model alters.
- An evaluation with 400 labelled fictional letters and CI quality gates (100 % of high-risk identifiers protected; 96.9 % of all items with rules alone, as a regression test).
- TypeScript, Vite, Tesseract.js, Firebase Hosting, App Check, installable PWA. Unit tests on Node's built-in runner, CI on GitHub Actions.
- I used Claude (Anthropic) as an AI coding assistant for much of the code and the docs. The Firebase and App Check setup, the live testing in Chrome, the user tests and the decisions about what to fix and ship were mine.

## Accomplishments
- Five testers used the live app with a sample letter: all five correctly named what the letter wants and the deadline, in a median of 3 minutes, and rated their trust that their data stayed private at 4.6/5. Aljihan said "It would be better if the deadline stood out a bit more", so every result now opens with a "Next deadline" banner. Christo: "The original letter was a bit confusing. With the app, I could understand the important parts without having to read everything." (Small sample, recruited by me, sample letters only; details in docs/USER_STUDY.md.)
- The evaluation found real gaps (unlabelled mobile numbers, Jobcenter numbers, names after "Ihr Kind") that the unit tests had missed; all fixed and now guarded by CI.

## Challenges
- `PREFER_ON_DEVICE` would silently send raw text to the cloud when Nano is missing, so I made routing explicit and fail-closed.
- Small models are unreliable at redaction on their own; rules do the guaranteed part, the model adds hints, and the model can never remove a redaction.
- IBANs printed in groups and followed by "BIC" broke every regex I tried; the detector now walks the exact IBAN length per country instead.
- The first live run found a race: the Send button worked while Gemini Nano was still looking for names, so a name only the model would catch could have reached the cloud. Sending is now locked until the on-device check finishes, with a timeout so a stuck model cannot block the app.
- Models count "binnen zwei Wochen" from today if you let them. The device now parses the letter date and states it in the prompt, and the UI labels such dates *Calculated from the letter* instead of *Found in letter*.
- A test with a photographed letter showed that "Klagenfurt", the city I live in, contains the court keyword "klage", so every letter from here was flagged as a court letter. It also showed that OCR puts a blank line after "Frau", which let a first name slip past the rules. Both are fixed and tested.

## What I learned
On-device and cloud models are not just fast and slow versions of the same thing. Giving each the job it is suited to, privacy on the device and reasoning in the cloud, made the product possible. And testing with a real photo and real people found problems that 400 generated letters never did.

## What's next
Android with Gemini Nano, PDF letters, more reply types, and a directory of free counselling services.

## Built during the submission period
All code in this repository was written during the #BuildHybridAI 2026 submission period.
