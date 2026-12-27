# Micro Drama Studio: step-by-step projects

The contract between the gateway (`gateway/`) and both screens (OpenHiggsBolt `src/apps/microdrama`,
remix-new-editor `src/components/studios/MicroDramaStudio`). Features: step-by-step flow, editing midway
with AI script help, reusable characters/scenes/props, voices + lip sync, subtitles + export, cost estimate.

## Rules

- `upstream/` stays unmodified. The gateway imports its agents and pipeline methods.
- The user's own MuAPI key pays. It is never written to disk or logs, and never returned.
- Every project belongs to one `owner`; anyone else gets 404.
- The old one-shot `/jobs` routes keep working unchanged.
- One running action per owner (409 otherwise).
- A failed item is never silently dropped: it gets `status: "failed"` and `error`, and export refuses to
  run with missing clips unless `skip_missing: true`, in which case it reports what it left out.
- Projects and finished files live under `MICRODRAMA_DATA_DIR`, a Beam volume in `beam_app.py`.
- Images, clips and audio returned by MuAPI must still work later: keep a copy on the volume (served by
  signed links) rather than relying on the provider URL staying alive.

## Project

```json
{
  "id": "32 hex", "created": 0, "updated": 0,
  "settings": {"mode": "idea2video|script2video", "idea": "", "script": "", "title": "", "style": "Cinematic",
               "notes": "", "aspect_ratio": "16:9|9:16|1:1", "clip_seconds": 5, "video_model": "seedance|kling"},
  "story": "",
  "scenes": [{"id": "", "title": "", "script": ""}],
  "assets": [{"id": "", "kind": "character|scene|prop", "name": "", "description": "", "outfit": "",
              "voice_id": "", "image_url": null, "status": "empty|ready|failed", "error": null}],
  "shots": [{"id": "", "scene_id": "", "visual": "", "motion": "", "audio": "", "speaker": "", "dialogue": "",
             "asset_ids": [], "frame_url": null, "video_url": null, "voice_url": null, "lipsync_url": null,
             "status": "empty|ready|failed", "error": null}],
  "export": {"video_url": null, "srt_url": null, "skipped": []},
  "task": {"action": null, "running": false, "message": "", "done": 0, "total": 0, "error": null}
}
```

## Routes (bearer gateway token, as `/jobs`)

- `POST /projects` `{owner, settings}` → project
- `GET /projects?owner=` → `{projects: [{id, title, updated}]}`
- `GET /projects/{id}?owner=` → project (media URLs are relative signed paths, `/media/...`)
- `PATCH /projects/{id}` `{owner, settings?, story?, scenes?, assets?, shots?}` → project. Lists replace the
  whole list; items keep their generated media by `id`. Client-sent media URL fields are ignored. Editing a
  shot's `visual` or `asset_ids` clears its frame and clips; `motion`/`audio` clears its clips;
  `dialogue`/`speaker` clears voice and lip sync; editing an asset's description/outfit clears its image.
  Any change clears `export`. 409 while a task is running.
- `POST /projects/{id}/actions` `{owner, muapi_key, action, ids?, instruction?, skip_missing?}` → project
  with `task.running: true` (202). Without `ids`, an action covers every item still missing its output.
- `POST /projects/{id}/estimate` `{owner, muapi_key, action, ids?}` →
  `{total: number|null, items: int, unpriced: int}` (USD; MuAPI
  `POST /api/v1/models/{model}/estimate-cost`, `null` when nothing could be priced; never guess).
- `GET /media/{id}/{file}?exp=&sig=` signed, no bearer.

## Actions

| action | does |
|---|---|
| `script` | idea → story + scenes (idea mode); script mode makes one scene from the script |
| `rewrite` | AI help: rewrite scene `ids[0]` following `instruction` |
| `assets` | list characters, scenes (locations) and props once for the whole drama |
| `images` | one reference image per asset (`ids` = assets) |
| `storyboard` | shots per scene, with `asset_ids`, `speaker`, `dialogue` (`ids` = scenes) |
| `frames` | first frame per shot, using the reference images of ALL its assets (`ids` = shots) |
| `videos` | clip per shot from its frame |
| `voices` | speech for shots with dialogue, MuAPI `minimax-speech-2.6-turbo` `{prompt, voice_id}`, speaker asset's `voice_id` |
| `lipsync` | MuAPI `latentsync-video` on clip + voice for shots that have both |
| `export` | join clips (lip-synced clip first; else clip with the voice track laid over) into one MP4, plus an SRT timed to the joined clips |

Voices offered by the screens: `English_expressive_narrator`, `English_radiant_girl`,
`English_magnetic_voiced_man`, `English_compelling_lady1`, `English_Trustworth_Man`, `English_CalmWoman`,
`English_Gentle-voiced_man`, `English_Graceful_Lady`, `English_Diligent_Man`, `English_PlayfulGirl`.

## App proxies

Both apps forward, adding `owner` from the signed-in user and, for actions and estimate, the user's MuAPI
key. They never take `owner` or `muapi_key` from the browser, and they turn relative `/media/...` paths in
responses into absolute gateway URLs.

- OpenHiggsBolt: `/api/microdrama/projects[...]` (catch-all route, PATCH added).
- remix-new-editor: `/api/microdrama?project=<id|new|list>[&op=actions|estimate]` with GET/POST/PATCH.

## Screen

Steps: Settings → Script → Assets → Storyboard → Video → Voice → Export. Each step lists its items, lets
the user edit them, shows the estimate before a paid button, redoes a single item, and shows failures.
Settings has "Make my drama" plus the step-by-step path; the existing one-click "Your dramas" history stays
reachable. No paid action runs without a click.
