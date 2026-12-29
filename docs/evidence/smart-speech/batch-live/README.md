# Personalized batch speech, four free engines, real browser

Spec: `e2e/smart-speech-batch-live.spec.ts`. Page: `/personalization-demo`, Personalize step, batch panel. Recipients Ada Lovelace (Analytical Engines, lantern discount) and Grace Hopper (Compiler Works, walnut discount).

Files: `<engine>-<ada|grace>__<lang>.wav` (saved from the panel's "Save audio" buttons), `<engine>-whisper.json` (whisper-verify.mjs, threshold 0.7), `whisper-leakage-summary.json`, `results.json` (jobs, dialogs, worker calls, Hugging Face requests per run, hosts, API paths), one screenshot per engine.

Results are summarised in `SMART_SPEECH_PARITY_AUDIT.md`. Agreement shows intelligibility, not correct pronunciation.
