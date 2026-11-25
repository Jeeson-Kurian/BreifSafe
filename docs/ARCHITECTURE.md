# Architecture

## Goals

1. The raw letter never leaves the browser tab.
2. The cloud model gets enough context to explain the letter well.
3. The user can verify both of the above without trusting us.

## Layers

```
src/core   pure functions, no I/O         -> unit-tested in Node
src/ai     Firebase AI Logic, Chrome AI   -> thin, orchestrates core
src/ui     DOM helpers                    -> no logic
src/main   controller and rendering
```

Everything that decides *what* is redacted, *what* is sent and *which* dates are real lives in `src/core` and is covered by tests. The AI layer only moves data between the core and the models.

## Model routing

| Handle | Firebase AI Logic mode | Input | Used for |
|---|---|---|---|
| `onDevice` | `ONLY_ON_DEVICE` | raw text or image | OCR (optional), offline explanation |
| `onDeviceEntities` | `ONLY_ON_DEVICE` + `responseConstraint` | raw text, chunked | name/address hints |
| `cloud` | `ONLY_IN_CLOUD` + `responseSchema` | redacted text | explanation, translation, deadlines |

`ONLY_ON_DEVICE` throws if Gemini Nano is unavailable. BriefSafe catches that and continues with rule-based redaction; it never retries the raw text in the cloud.

The router (`explainLetter` in `src/ai/pipeline.ts`) picks cloud when online and on-device when offline or when the user enables *Simulate offline*. Because the choice is explicit, the ledger records the true source of every call.

## Redaction pipeline

1. **Rules** (`detectors.ts`)
   - IBANs: walk from the country code and take exactly the country's IBAN length, then validate mod-97. A greedy regex would swallow a following `BIC`.
   - National IDs: Austrian SVNR (weighted mod-11) and German Steuer-ID (ISO 7064 MOD 11,10) are only flagged when the check digit is valid, which keeps ordinary reference numbers from being flagged.
   - Labelled IDs: about 50 German labels (*Geschäftszahl*, *Kundennummer*, *Kennzeichen*, …). The value is redacted, the label is kept so the model still knows what the number is.
   - Contacts, street addresses, postcode + city lines, dates of birth.
   - Names from letter structure: salutations, *Frau/Herrn* address blocks, *Name:* labels, signatures (*i.A.*, *gez.*).
2. **Gemini Nano hints** (`entitiesToDetections`): the model returns strings; only strings that literally occur in the text become detections. The model can add redactions, never invent or remove them.
3. **User terms**: anything typed into *Hide something else*.
4. **Merge** (`redactor.ts`): overlapping spans merge, the higher-risk kind wins. Every name is propagated to all other occurrences of the full name and of each name token.
5. **Placeholders**: equal values get equal placeholders (`[PERSON_1]` everywhere), so the cloud model can still say "you, [PERSON_1], must…".
6. **Send gate**: the high-risk detectors run again on the redacted payload. Any hit blocks the request.
7. **Rehydration**: placeholders in the model's answer are replaced with the originals in the browser.

## Deadline grounding

`deadlines.ts` parses numeric and named-month dates and relative periods (*binnen zwei Wochen*, *innerhalb eines Monats*) counted from the detected letter date. Each model deadline is checked against these dates:

- **Found in letter**: the date appears in the letter or follows from a stated period.
- **Inferred by AI, check it**: the model produced a date we cannot find.

Dates found by the parser but missing from the model's answer are shown as well, so a deadline can never disappear because the model skipped it.

## Why no framework

The UI has four steps and a side panel. Plain TypeScript and DOM APIs keep the dependency list to two runtime packages (Firebase, Tesseract.js), which matters for an app whose main promise is about where data goes. All dynamic text is set through `textContent`.
