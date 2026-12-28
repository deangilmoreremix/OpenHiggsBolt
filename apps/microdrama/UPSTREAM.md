# AI Micro Drama upstream copy

- Source: https://github.com/Anil-matcha/Open-AI-Micro-Drama-Generator
- Commit: `6861d7ac19a7c90d840b5d544468ef47d66a67fc`
- `upstream/` is that commit plus one edit, approved by the owner; change nothing else without asking.
  - `server/pipelines/script2video.py`: the fixed 16:9 shape and 5-second clip length are read from `VIDEO_ASPECT` and `CLIP_SECONDS` (same defaults).
- The video-model choice needs no edit: it sets upstream's own `SKIP_SEEDANCE` switch.
- Left out: the root demo video (`*.mp4`).
- Licence: the upstream README says MIT and links a `LICENSE` file that the repository does not contain.
- Studio screen: `src/apps/microdrama`; wrapper and deploy files: `gateway/`, `Dockerfile`, `beam_app.py`. Not deployed.
- Step-by-step projects (`STUDIO_API.md`): `gateway/projects.py`, `actions.py`, `muapi.py`, `store.py` import upstream's agents and tools; no upstream edit.
