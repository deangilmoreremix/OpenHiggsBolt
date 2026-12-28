# Smart Speech: open release items

Redistribution of Piper, eSpeak NG and HeadTTS runtime components (details: `public/licenses/smart-speech/SOURCE-AND-NOTICES.txt`, `THIRD_PARTY_NOTICES.md`).

| # | Item | Status |
|---|---|---|
| 1 | The exact commits of `rhasspy/espeak-ng` and `wide-video/piper-phonemize` that built `@diffusionstudio/piper-wasm` 1.0.0 are not stated by the package (its README clones the default branch). The GPL-3.0 corresponding source for the eSpeak NG part is therefore pointed to by repository, not by commit. | Open. Needs the package author's build record, or rebuilding and pinning from source. |
| 2 | No licence file was found for `@diffusionstudio/piper-wasm` and `@diffusionstudio/vits-web` (the packages declare MIT in `package.json` only). Attribution is given from `package.json`. | Open. Low risk; confirm with the authors if a copyright line is wanted. |
| 3 | The eSpeak NG (GPL-3.0-or-later) obligations beyond notice, licence copy and source pointer (how the app as a whole is licensed with that component) are a licensing decision, not made here. The existing `THIRD_PARTY_NOTICES.md` entry for `phonemizer` records the owner's confirmation for the Kokoro path; the same confirmation is not recorded for the Piper runtime. | Open for the project owner. |
| 4 | Piper voice files are downloaded from Hugging Face, not redistributed; each voice has its own model-card licence. | Not a blocker (not redistributed). |
