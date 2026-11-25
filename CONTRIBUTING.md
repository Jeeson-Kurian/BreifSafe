# Contributing

Thanks for helping make official letters less scary.

## Development

```bash
npm install
npm run dev      # app on http://localhost:5173
npm run check    # typecheck + unit tests, run before every PR
```

## Ground rules

- **Privacy first.** Any change that sends data off the device must go through `explainLetter` and the send gate, and must be visible in the privacy ledger. PRs that add network calls with letter content anywhere else will not be merged.
- **Logic goes in `src/core`** and comes with tests. `src/ai` and `src/main.ts` should stay thin.
- **No `innerHTML`** with letter or model text. Use the `h()` helper.
- **New detectors** need a positive test, a negative test (something that looks similar but must not be redacted), and a fictional example. Never commit real letters or real personal data.
- Keep dependencies minimal. Discuss new runtime dependencies in an issue first.

## Commit messages

Short imperative subject (`Add Swiss AHV number detector`), body explaining the why when it is not obvious.
