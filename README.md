# BriefSafe

**Understand official German letters in your language, without handing your personal data to the cloud.**

BriefSafe reads a photo of a letter from the tax office, the municipality, an insurer or a landlord and explains it: what it is, what you have to do, and by when. Names, addresses, IBANs, tax and social security numbers are removed **on your device** first. Only the redacted text goes to Gemini in the cloud, and your data is put back into the answer locally.

> Built for **#BuildHybridAI 2026** (Firebase AI Logic hybrid inference, Web/Chrome).

[![CI](https://github.com/Jeeson-Kurian/BreifSafe/actions/workflows/ci.yml/badge.svg)](https://github.com/Jeeson-Kurian/BreifSafe/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

---

## Why this exists

Millions of people in Austria and Germany get official letters in a language they are still learning. The letters matter: a missed *Einspruchsfrist* makes a fine final, a missed request from the *Finanzamt* costs a refund, a missed payment reminder ends in fees.

The obvious fix, pasting the letter into a chatbot, means uploading a document full of the most sensitive data a person has: full name, home address, bank account, tax ID, social security number, date of birth. Under GDPR, and for anyone who has had their identity misused, that is a real cost.

BriefSafe splits the work so that neither side has to compromise:

| Step | Where it runs | Sees personal data? |
|---|---|---|
| Read the photo (OCR) | Browser (Tesseract WASM) or Gemini Nano, `ONLY_ON_DEVICE` | Yes, never leaves the tab |
| Find personal data | Rule engine + Gemini Nano, `ONLY_ON_DEVICE` | Yes, never leaves the tab |
| Redact + send gate | Browser | Yes, never leaves the tab |
| Explain, translate, extract deadlines | Gemini, `ONLY_IN_CLOUD` | **No**, placeholders only |
| Put your data back in | Browser | Yes, never leaves the tab |
| Offline fallback | Gemini Nano, `ONLY_ON_DEVICE` | Redacted text only |

The hybrid split is the product, not a fallback: small on-device model for the privacy-critical work, large cloud model for the reasoning-heavy work, and a visible boundary between the two.

## Features

- **On-device redaction you can audit.** Every detected item is highlighted in the letter and listed with its type and who found it (rule, Gemini Nano, or you). Low-risk items can be un-ticked; IBANs, tax/social security numbers, phone numbers, e-mails and birth dates are always removed.
- **Send gate.** Before any cloud call, the high-risk detectors run again on the redacted payload. If anything is found, the request is blocked.
- **Privacy ledger.** Every step is logged with where it ran. Cloud steps store the exact payload and its SHA-256, so the user can see character by character what left the device. Exportable as JSON.
- **Plain-language explanation in 12 languages**, including Einfache Sprache, Turkish, Arabic, Ukrainian, BKS, Farsi, Hindi and Malayalam.
- **Deadlines you can trust.** A deterministic parser finds dates and periods (*binnen zwei Wochen*, *bis spätestens 10.12.2026*) in the letter. Every deadline the model returns is marked either *Found in letter* or *Inferred by AI, check it*. One click exports them to your calendar (`.ics` with a 3-day reminder).
- **Works offline.** Without a network, Gemini Nano gives a short explanation on the device.
- **No account, no storage.** Nothing is persisted except the chosen output language.

## How it works

```mermaid
flowchart LR
    A[Photo or text] -->|Tesseract WASM / Gemini Nano| B[Raw text]
    B --> C{Detect PII}
    C -->|rules: IBAN mod-97, SVNR, Steuer-ID checksums, labels, addresses| D[Detections]
    C -->|Gemini Nano ONLY_ON_DEVICE| D
    D --> E[Review and redact]
    E --> F{Send gate}
    F -->|blocked| E
    F -->|online| G[Gemini ONLY_IN_CLOUD<br/>redacted text only]
    F -->|offline| H[Gemini Nano ONLY_ON_DEVICE]
    G --> I[Rehydrate placeholders locally]
    H --> I
    I --> J[Explanation, deadlines, .ics]
    subgraph Device
      A
      B
      C
      D
      E
      F
      H
      I
      J
    end
```

**Why explicit `ONLY_*` modes instead of `PREFER_ON_DEVICE`?** `PREFER_*` modes choose the source at runtime and fall back silently. That is the right default for most apps, but for BriefSafe it would mean the raw letter *could* reach the cloud whenever Gemini Nano is unavailable. Raw-text steps therefore use `ONLY_ON_DEVICE` (which fails closed), the explanation uses `ONLY_IN_CLOUD` on redacted text, and the app routes between them itself, so the ledger can state the source of every call with certainty.

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/PRIVACY.md](docs/PRIVACY.md)

## Quick start

Requirements: Node.js 22.18+, Chrome 139+ on desktop for on-device AI.

```bash
git clone https://github.com/Jeeson-Kurian/BreifSafe.git
cd BreifSafe
npm install
cp .env.example .env.local   # fill in your Firebase web config (see below)
npm run dev
```

Open http://localhost:5173 and click one of the sample letters.

Without Firebase config the app runs in **local mode**: OCR, redaction, the review step and deadline detection all work; only the AI steps are disabled.

### Firebase setup

1. Create a Firebase project and a **Web app**; copy its config into `.env.local`.
2. In the console, open **AI Logic** and enable the **Gemini Developer API**.
3. Open **App Check**, register the web app with **reCAPTCHA Enterprise** and put the site key in `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`.
4. For local development, start `npm run dev`, copy the debug token the SDK prints to the browser console, and add it under **App Check → Apps → Manage debug tokens**. Do not add `localhost` to the reCAPTCHA domains.

### Enable Gemini Nano in Chrome

1. Use Chrome 139 or newer on desktop with enough free disk space for the model.
2. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to **Enabled**, restart Chrome.
3. In BriefSafe, click **Download** next to *On-device AI* in the header. The status turns green when the model is ready.

### Deploy

```bash
cp .firebaserc.example .firebaserc   # set your project id
npm run deploy                        # builds and deploys to Firebase Hosting
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm test` | Unit tests (Node's built-in test runner, no extra dependencies) |
| `npm run typecheck` | Strict TypeScript check |
| `npm run build` | Typecheck + production build to `dist/` |
| `npm run deploy` | Build + Firebase Hosting deploy |

## Project structure

```
src/
  core/          Pure, tested logic. No browser or network access.
    detectors.ts   Rule-based PII detection for AT/DE letters
    checksums.ts   IBAN mod-97, Austrian SVNR, German Steuer-ID validators
    redactor.ts    Merge, placeholder, send gate, rehydration
    deadlines.ts   German date and period parser, grounding check
    explanation.ts Prompts, output schema validation
    ledger.ts      Privacy ledger
    ics.ts         RFC 5545 calendar export
  ai/            Firebase AI Logic and browser AI integration
    firebase.ts    App Check, ONLY_ON_DEVICE / ONLY_IN_CLOUD model handles
    pipeline.ts    Orchestration, every step recorded in the ledger
    ocr.ts         Tesseract.js and Gemini Nano multimodal OCR
    device-model.ts  Gemini Nano availability and download
  ui/            DOM helpers and labels
  samples/       Fictional sample letters
tests/           Unit tests for everything in src/core
docs/            Architecture, privacy model, demo script
```

## Testing

```bash
npm test
```

The suite covers checksum validation, every detector (including edge cases such as IBANs followed by `BIC`, names with non-German letters, amounts that look like postcodes), placeholder consistency, the send gate on all sample letters, date and period parsing, `.ics` folding and escaping, and the ledger.

## Limitations

- Redaction is a strong safeguard, not a guarantee. Unusual layouts can hide a name from both the rules and the model, which is why the review step exists and why the payload is shown before sending.
- Relative deadlines are counted from the letter date. The legal start is often the delivery date, so BriefSafe shows the earliest plausible date and says so.
- Gemini Nano runs only in desktop Chrome with the model downloaded. Other browsers get rule-based redaction and the cloud explanation.
- BriefSafe gives general information, not legal advice.

## Roadmap

- Android app with Gemini Nano through Firebase AI Logic
- PDF letters (text layer extraction in the browser)
- Reply drafting ("I'm asking for an extension"), written locally from a cloud template
- Counselling-service directory per city

## License

[MIT](LICENSE)
