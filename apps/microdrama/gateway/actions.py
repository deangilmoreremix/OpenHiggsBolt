"""Runs ONE project action in its own process (like runner.py), with the user's key only in the environment.

cwd is the project directory. Progress is written to project.json; generated files are copied to media/.
"""
import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, os.environ.get("MICRODRAMA_UPSTREAM") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "upstream", "server"))

import httpx

import muapi
import store
from agents.character_extractor import CharacterExtractor
from agents.screenwriter import Screenwriter
from agents.storyboard_artist import StoryboardArtist
from interfaces.character import CharacterInScene
from tools import muapi_image_generator as images_mod
from tools import muapi_video_generator as video_mod
from tools.muapi_llm import MuAPILLM
from utils.video import concatenate_videos, download_video

DIR = Path.cwd()
MEDIA = DIR / "media"
KEY = os.environ.get("MUAPI_KEY", "")
PLACEHOLDERS = (images_mod._SANDBOX_IMAGE_URL, video_mod._SANDBOX_VIDEO_URL)


class StrictLLM(MuAPILLM):
    """Upstream's agents pass sample content as a fallback; here no text means failure."""
    last = ""

    async def complete(self, prompt, system_prompt=None, timeout=120, fallback=None):
        self.last = await super().complete(prompt, system_prompt=system_prompt, timeout=timeout)
        return self.last


def agent(cls):
    made = cls()
    made.llm = StrictLLM()
    return made


def parse(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("```")[1].removeprefix("json")
    return json.loads(raw)


async def ask(prompt: str) -> dict:
    return parse(await StrictLLM().complete(prompt, system_prompt="Respond ONLY with valid JSON, no markdown."))


def reason(error: Exception) -> str:
    if isinstance(error, httpx.HTTPStatusError):
        text = f"MuAPI refused the request (HTTP {error.response.status_code})"
    else:
        text = str(error) or type(error).__name__
    return (text.replace(KEY, "***") if KEY else text)[:300]


async def keep(url: str, extension: str) -> str:
    """Copy a generated file onto the volume and return its stored name."""
    if not isinstance(url, str) or url in PLACEHOLDERS or not url.startswith("https://"):
        raise RuntimeError("MuAPI did not generate this: check the API key has access to the model")
    suffix = Path(urlparse(url).path).suffix.lower()
    if suffix not in (".png", ".jpg", ".jpeg", ".webp", ".mp4", ".mov", ".webm", ".mp3", ".wav", ".m4a", ".ogg", ".flac"):
        suffix = extension
    name = store.new_id() + suffix
    await download_video(url, str(MEDIA / name))
    return name


async def public(name: str) -> str:
    return await muapi.upload(MEDIA / name, KEY)


# --- paid jobs ---
# What was submitted is kept on the item (item["pending"][action]) until the result is safely on the volume, so
# trying again collects that job instead of paying for another one.

POLL_TRIES = 5
LATER = "the job is already paid for: run this step again to collect it"
UNSURE = ("MuAPI may already have accepted and charged this job, so it is not sent again. "
          "Check your MuAPI history; to pay for a new one, change this item's text and run the step")


async def submit(model: str, payload: dict) -> str:
    headers = {"x-api-key": KEY, "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(f"{muapi.BASE}/{model}", headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
    request_id = data.get("request_id") or data.get("id")
    if not request_id:
        raise ValueError("MuAPI returned no request id")
    return request_id


async def wait(gen, request_id: str) -> dict:
    """Upstream's poller, restarted after a hiccup. It raises RuntimeError only when the job itself failed."""
    for attempt in range(POLL_TRIES):
        try:
            return await gen._poll_until_done(request_id, timeout=600)
        except (httpx.HTTPError, ValueError):
            if attempt == POLL_TRIES - 1:
                raise
            await asyncio.sleep(2 ** attempt)


def gone(error: Exception) -> bool:
    return isinstance(error, httpx.HTTPStatusError) and error.response.status_code in (404, 410)


async def paid(project: dict, item: dict, action: str, choices: list, extension: str, gen=None) -> str:
    """Run one job and return the stored file name.

    choices are (model, async payload) in order of preference. The next one is submitted only when MuAPI rejected
    the submission or reported the job failed, never because we lost track of an accepted job.
    """
    gen = gen or images_mod.MuAPIImageGenerator()
    jobs = item.setdefault("pending", {})
    job = jobs.get(action)
    if job and job["model"] not in [m for m, _ in choices]:  # the model setting changed since it was submitted
        choices = [(job["model"], None), *choices]
    first = [m for m, _ in choices].index(job["model"]) if job else 0

    def drop() -> None:
        jobs.pop(action, None)
        store.save(DIR, project)

    for number, (model, payload) in enumerate(choices[first:], first):
        last = number == len(choices) - 1
        job = jobs.get(action)
        if job and not job["id"]:  # sent, but we never learned the outcome
            raise RuntimeError(UNSURE)
        resumed = bool(job)
        if not job:
            body = await payload()
            job = jobs[action] = {"model": model, "id": None}
            store.save(DIR, project)  # before sending, so a lost response cannot lead to a second charge
            try:
                job["id"] = await submit(model, body)
            except httpx.HTTPStatusError as e:
                if e.response.status_code in (408, 502, 504):  # a gateway error may hide an accepted job
                    raise RuntimeError(f"{reason(e)}. {UNSURE}") from e
                drop()
                if last:
                    raise
                continue
            except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):  # never sent
                drop()
                raise
            except Exception as e:
                raise RuntimeError(f"{reason(e)}. {UNSURE}") from e
            store.save(DIR, project)
        if "url" not in job:
            try:
                result = await wait(gen, job["id"])
            except RuntimeError:  # failed or cancelled
                drop()
                if last:
                    raise
                continue
            except Exception as e:
                if resumed and gone(e):
                    drop()
                    raise
                raise RuntimeError(f"Lost contact with MuAPI ({reason(e)}); {LATER}") from e
            try:
                job["url"] = gen._extract_url(result)
            except ValueError:
                drop()
                raise
            store.save(DIR, project)
        url = job["url"]
        if not isinstance(url, str) or url in PLACEHOLDERS or not url.startswith("https://"):
            drop()  # nothing to collect; keep() explains
        try:
            return await keep(url, extension)
        except (httpx.HTTPError, OSError) as e:
            if resumed and gone(e):
                drop()
                raise
            raise RuntimeError(f"Could not download the result ({reason(e)}); {LATER}") from e


def ready(payload: dict):
    async def build() -> dict:
        return payload
    return build


# --- text actions ---

async def script(project: dict, _item, _instruction) -> None:
    s = project["settings"]
    if s["mode"] == "script2video":
        story, scenes = "", [{"title": s["title"] or "Scene 1", "script": s["script"]}]
    else:
        writer = agent(Screenwriter)
        requirement = f"{s['notes']}\nStyle: {s['style']}".strip()
        story = await writer.develop_story(s["idea"], requirement)
        scripts = await writer.write_script_based_on_story(story, requirement)
        if not scripts:
            raise RuntimeError("The screenwriter returned no scenes")
        titles = [x.get("title") for x in parse(writer.llm.last).get("scenes", [])]
        scenes = [{"title": titles[i] or f"Scene {i + 1}", "script": text} for i, text in enumerate(scripts)]
    project["story"] = story
    project["scenes"] = [{"id": store.new_id(), **scene} for scene in scenes]
    project["shots"] = []  # they belonged to the replaced scenes


async def rewrite(project: dict, scene: dict, instruction: str) -> None:
    data = await ask(f"Rewrite this scene script. Instruction: {instruction or 'improve it'}\n\nStory: {project['story']}\n\n"
                     f"Scene:\n{scene['script']}\n\nReturn {{\"script\": \"...\"}}")
    if not str(data.get("script") or "").strip():
        raise RuntimeError("The rewrite came back empty")
    scene["script"] = str(data["script"])


async def assets(project: dict, _item, _instruction) -> None:
    text = "\n\n".join([project["story"], *(s["script"] for s in project["scenes"])]).strip()
    if not text:
        raise RuntimeError("Write the script first")
    characters = await agent(CharacterExtractor).extract_characters(text)
    extra = await ask(
        "List every distinct location and important prop in this drama once, and pick a speaking voice for each character.\n"
        f"Characters: {[c.name for c in characters]}\nVoices: {list(store.VOICES)}\n\n{text}\n\n"
        'Return {"scenes": [{"name": "", "description": ""}], "props": [{"name": "", "description": ""}], '
        '"voices": {"Character name": "voice id"}}')
    voices = extra.get("voices") or {}
    found = [("character", c.name, c.static_features, c.dynamic_features, voices.get(c.name)) for c in characters if c.is_visible]
    found += [(kind, str(x.get("name") or ""), str(x.get("description") or ""), "", "")
              for kind, key in (("scene", "scenes"), ("prop", "props")) for x in extra.get(key) or []]
    have = {(a["kind"], a["name"].lower()) for a in project["assets"]}
    for kind, name, description, outfit, voice in found:
        if name.strip() and (kind, name.lower()) not in have:
            have.add((kind, name.lower()))
            project["assets"].append(store.refresh({"id": store.new_id(), "kind": kind, "name": name, "description": description,
                                                    "outfit": outfit, "voice_id": voice if voice in store.VOICES else "",
                                                    "image_url": None}))


async def storyboard(project: dict, scene: dict, _instruction) -> None:
    present = project["assets"]
    characters = [CharacterInScene(idx=i, name=a["name"], static_features=a["description"], dynamic_features=a["outfit"])
                  for i, a in enumerate(x for x in present if x["kind"] == "character")]
    s = project["settings"]
    briefs = await agent(StoryboardArtist).design_storyboard(scene["script"], characters, f"{s['notes']}. Style: {s['style']}")
    if not briefs:
        raise RuntimeError("The storyboard came back empty")
    data = await ask(
        "For each storyboard shot below, say who speaks, the exact words spoken (empty strings if nobody speaks), "
        "and which of the listed assets are visible.\n"
        f"Scene script:\n{scene['script']}\nAssets: {[a['name'] for a in present]}\n"
        f"Shots: {json.dumps([b.model_dump() for b in briefs])}\n"
        'Return {"shots": [{"speaker": "", "dialogue": "", "assets": ["name"]}]} with one entry per shot, in order.')
    lines = data.get("shots") or []
    if len(lines) != len(briefs):
        raise RuntimeError("The dialogue breakdown did not match the shots")
    by_name = {a["name"].lower(): a["id"] for a in present}
    shots = [store.refresh({"id": store.new_id(), "scene_id": scene["id"], "visual": b.visual_desc, "motion": b.motion_desc,
                            "audio": b.audio_desc, "speaker": str(x.get("speaker") or ""), "dialogue": str(x.get("dialogue") or ""),
                            "asset_ids": [by_name[n.lower()] for n in x.get("assets") or [] if str(n).lower() in by_name],
                            "frame_url": None, "video_url": None, "voice_url": None, "lipsync_url": None})
             for b, x in zip(briefs, lines)]
    project["shots"] = [x for x in project["shots"] if x["scene_id"] != scene["id"]] + shots
    project["shots"] = store.ordered_shots(project)


def storyboard_failed(project: dict, scene: dict, message: str) -> None:
    """Keep a visible failed shot for a scene with none, so export cannot drop the scene unnoticed."""
    mine = [x for x in project["shots"] if x["scene_id"] == scene["id"]]
    if not mine:
        mine = [{"id": store.new_id(), "scene_id": scene["id"], "visual": "", "motion": "", "audio": "", "speaker": "",
                 "dialogue": "", "asset_ids": [], "frame_url": None, "video_url": None, "voice_url": None, "lipsync_url": None}]
        project["shots"] += mine
    mine[0].setdefault("errors", {})["storyboard"] = message
    store.refresh(mine[0])


# --- media actions: each returns the stored file name ---

async def images(project: dict, asset: dict) -> str:
    s = project["settings"]
    what = {"character": "Character reference portrait, full face visible, neutral background, of",
            "scene": "Empty location reference, no people, of", "prop": "Product reference shot, plain background, of"}
    prompt = (f"{what[asset['kind']]} {asset['name']}. {asset['description']}. "
              f"{'Wearing ' + asset['outfit'] + '. ' if asset['outfit'] else ''}Style: {s['style']}.")
    model, inputs = muapi.estimate_request(project, "images", asset)
    return await paid(project, asset, "images", [(model, ready({**inputs, "prompt": prompt}))], ".png")


async def frames(project: dict, shot: dict) -> str:
    if not shot["visual"].strip():
        raise RuntimeError("Storyboard this scene first")
    s = project["settings"]
    used = [a for a in project["assets"] if a["id"] in shot["asset_ids"]]
    cast = "; ".join(f"{a['name']} ({a['outfit'] or a['description']})" for a in used)
    prompt = (f"{shot['visual']}. {cast}. Style: {s['style']}. Cinematic composition, "
              f"{s['aspect_ratio']} aspect ratio, high quality, detailed.")

    async def payload() -> dict:
        if not used:
            return {"prompt": prompt, "aspect_ratio": s["aspect_ratio"], "quality": "high"}
        lacking = [a["name"] for a in used if not a.get("image_url")]
        if lacking:
            raise RuntimeError(f"Make the image for {', '.join(lacking)} first")
        # upstream takes one reference; every asset's image is needed here
        return {"prompt": prompt, "aspect_ratio": s["aspect_ratio"], "resolution": "2k",
                "images_list": [await public(a["image_url"]) for a in used]}

    return await paid(project, shot, "frames", [(muapi.model("frame" if used else "portrait"), payload)], ".png")


async def videos(project: dict, shot: dict) -> str:
    """Not upstream's generate_video_from_image: it resubmits to Kling after any error, even a polling one."""
    if not shot.get("frame_url"):
        raise RuntimeError("Make the frame first")
    s = project["settings"]
    prompt, aspect, duration = f"{shot['motion']}. {shot['audio']}", s["aspect_ratio"], s["clip_seconds"]

    async def seedance() -> dict:
        return {"prompt": prompt, "images_list": [await public(shot["frame_url"])], "duration": duration, "aspect_ratio": aspect}

    async def kling() -> dict:
        return {"prompt": prompt, "image_url": await public(shot["frame_url"]), "duration": 5 if duration <= 7 else 10,
                "aspect_ratio": aspect}

    choices = [(muapi.model("seedance"), seedance), (muapi.model("kling"), kling)]
    if s["video_model"] == "kling":
        choices = choices[1:]
    return await paid(project, shot, "videos", choices, ".mp4", video_mod.MuAPIVideoGenerator())


async def voices(project: dict, shot: dict) -> str:
    model, inputs = muapi.estimate_request(project, "voices", shot)
    return await paid(project, shot, "voices", [(model, ready(inputs))], ".mp3")


async def lipsync(project: dict, shot: dict) -> str:
    async def payload() -> dict:
        return {"video_url": await public(shot["video_url"]), "audio_url": await public(shot["voice_url"])}

    return await paid(project, shot, "lipsync", [(muapi.LIPSYNC_MODEL, payload)], ".mp4")


# --- export ---

def probe(path: Path, *entries: str) -> str:
    return subprocess.run(["ffprobe", "-v", "error", *entries, "-of", "csv=p=0", str(path)],
                          check=True, capture_output=True, text=True).stdout.strip()


def seconds(path: Path) -> float:
    return float(probe(path, "-show_entries", "format=duration"))


def lay_voice(clip: Path, voice: Path, out: Path) -> None:
    """Mix the voice over the clip; a longer line holds the last frame instead of being cut off."""
    length = max(seconds(clip), seconds(voice))
    has_audio = probe(clip, "-select_streams", "a", "-show_entries", "stream=index")
    audio = "[0:a][1:a]amix=inputs=2:duration=longest,apad[a]" if has_audio else "[1:a]apad[a]"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(clip), "-i", str(voice), "-filter_complex",
                    f"[0:v]tpad=stop_mode=clone:stop_duration={length - seconds(clip):.3f}[v];{audio}",
                    "-map", "[v]", "-map", "[a]", "-t", f"{length:.3f}", "-c:v", "libx264", "-c:a", "aac", str(out)], check=True)


def stamp(t: float) -> str:
    ms = round(t * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


async def export(project: dict) -> str:
    left_out = store.missing_clips(project)
    paths, cues, clock, unvoiced = [], [], 0.0, 0
    for shot in store.ordered_shots(project):
        if not shot.get("video_url"):
            continue
        voice = MEDIA / shot["voice_url"] if shot.get("voice_url") else None
        if shot.get("lipsync_url"):
            clip = MEDIA / shot["lipsync_url"]
        elif voice:
            clip = DIR / f"mix_{shot['id']}.mp4"
            lay_voice(MEDIA / shot["video_url"], voice, clip)
        else:
            clip = MEDIA / shot["video_url"]
        length = seconds(clip)
        line = " ".join(shot.get("dialogue", "").split())
        if line:
            cues.append((clock, clock + (min(length, seconds(voice)) if voice else length), line))
            unvoiced += not voice
        clock += length
        paths.append(str(clip))
    if not paths:
        raise RuntimeError("There are no clips to export")
    video, srt = store.new_id() + ".mp4", store.new_id() + ".srt"
    await concatenate_videos(paths, str(MEDIA / video))
    for temp in DIR.glob("mix_*.mp4"):
        temp.unlink()
    (MEDIA / srt).write_text("".join(f"{i}\n{stamp(a)} --> {stamp(b)}\n{text}\n\n" for i, (a, b, text) in enumerate(cues, 1)),
                             encoding="utf-8")
    project["export"] = {"video_url": video, "srt_url": srt, "skipped": left_out}
    notes = [f"left out {len(left_out)} missing" if left_out else "",
             f"{unvoiced} lines have no generated voice" if unvoiced else ""]
    return "Export ready" + "".join(f"; {n}" for n in notes if n)


# What a freshly made file makes out of date.
STALE = {"images": (), "frames": ("video_url", "lipsync_url"), "videos": ("lipsync_url",),
         "voices": ("lipsync_url",), "lipsync": ()}


async def main() -> None:
    request = json.load(sys.stdin)
    action = request["action"]
    MEDIA.mkdir(exist_ok=True)
    project = store.load(DIR)
    task = project["task"]
    items = store.select(project, action, request.get("ids"))
    task["total"] = 1 if action == "export" else len(items)
    store.save(DIR, project)
    failures = []
    limit = asyncio.Semaphore(3)

    async def one(item: dict) -> None:
        async with limit:
            try:
                if action in STALE:
                    field = next(f for f, step in store.STEP.items() if step == action)
                    name = await globals()[action](project, item)
                    store.clear(item, *STALE[action])
                    item[field] = name
                    item.get("pending", {}).pop(action, None)
                    item["errors"].pop(action, None)
                    item["errors"].pop("storyboard", None)
                    store.refresh(item)
                else:
                    await globals()[action](project, item, request.get("instruction", ""))
                store.clear_export(project)
            except Exception as e:
                message = reason(e)
                failures.append(message)
                if action in STALE:
                    item.setdefault("errors", {})[action] = message
                    store.refresh(item)
                elif action == "storyboard":
                    storyboard_failed(project, item, message)
            task["done"] += 1
            store.save(DIR, project)

    try:
        if action == "export":
            task["message"] = await export(project)
            task["done"] = 1
        else:
            if action in STALE or action == "storyboard":
                await asyncio.gather(*(one(x) for x in items))
            else:
                for item in items:
                    await one(item)
            task["message"] = "Done" if items else "Nothing to do"
        if failures:
            task["error"] = failures[0] if task["total"] == 1 else f"{len(failures)} of {task['total']} failed: {failures[0]}"
            task["message"] = "Finished with errors"
    except Exception as e:
        task["error"], task["message"] = reason(e), "Failed"
    task["running"] = False
    store.save(DIR, project)


if __name__ == "__main__":
    asyncio.run(main())
