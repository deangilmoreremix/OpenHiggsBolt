"""Runs ONE upstream MicroDrama job in its own process.

Upstream reads MUAPI_KEY from the environment, so a process per job gives every user their own key
without editing upstream. Progress events are appended to events.jsonl in the job directory (cwd).
"""
import asyncio
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, os.environ.get("MICRODRAMA_UPSTREAM") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "upstream", "server"))


MAX_SHOTS = 6  # a whole drama, so at most 6 video clips
MAX_SCENES = 3
MAX_PORTRAITS = 3
MAX_REFERENCES = 4  # what flux-2-klein-4b-edit takes in images_list
# z-image-turbo takes a size, not a shape (multiples of 16, inside its 256-1536 range).
SIZES = {"16:9": (1280, 720), "9:16": (720, 1280), "1:1": (1024, 1024), "2:3": (832, 1248)}
EVENTS = "events.jsonl"


def keep_ending(items: list, limit: int) -> list:
    """Cuts a list to the limit but keeps its last item, which closes the story."""
    return items if len(items) <= limit else items[:limit - 1] + items[-1:]


def fail_job(message: str) -> None:
    """Ends the whole job. Upstream would swallow an exception here (no portrait, another frame, next scene)
    and go on spending credits."""
    with open(EVENTS, "a", encoding="utf-8") as log:
        log.write(json.dumps({"type": "error", "progress": -1, "message": message}) + "\n")
    os._exit(1)


def mentions(name: str, text: str) -> bool:
    return re.search(rf"(?<!\w){re.escape(name)}(?!\w)", text, re.IGNORECASE) is not None


async def image(self, model: str, payload: dict) -> str:
    """One image from MuAPI, with no placeholder."""
    import httpx
    try:
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(f"https://api.muapi.ai/api/v1/{model}", headers=self.headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        request_id = data.get("request_id") or data.get("id")
        if not request_id:
            raise ValueError(f"No request_id from {model}: {data}")
        return self._extract_url(await self._poll_until_done(request_id, timeout=300))
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (401, 403):
            fail_job("MuAPI refused the image model. Check your API key and that your account can use it.")
        raise


async def text_image(self, prompt: str, aspect_ratio: str = "1:1") -> str:
    model = os.environ["PORTRAIT_MODEL"]
    if model == "z-image-turbo":
        width, height = SIZES[aspect_ratio]
        return await image(self, model, {"prompt": prompt, "width": width, "height": height})
    return await image(self, model, {"prompt": prompt, "aspect_ratio": aspect_ratio, "quality": "high"})


async def reference_image(self, prompt: str, reference_urls: list, aspect_ratio: str = "16:9") -> str:
    model = os.environ["FRAME_MODEL"]
    payload = {"prompt": prompt, "images_list": reference_urls, "aspect_ratio": aspect_ratio}
    if model != "flux-2-klein-4b-edit":
        payload["resolution"] = "2k"
    return await image(self, model, payload)


def pick_uploads(names: list, text: str, shown: dict) -> list:
    """The uploads a frame references: those the shot names, least shown first, as many as the model takes."""
    picked = sorted((n for n in names if mentions(n, text)), key=lambda n: shown.get(n, 0))[:MAX_REFERENCES]
    for n in picked:
        shown[n] = shown.get(n, 0) + 1
    return picked


def use_uploads(characters: list, images: list) -> None:
    """Puts the user's photos and pictures into upstream's drama. Call before limit_drama."""
    from agents.character_extractor import CharacterExtractor
    from interfaces.character import CharacterInScene
    from pipelines.script2video import Script2VideoPipeline

    photos = {c["name"]: c["url"] for c in characters}
    uploads = {**photos, **{i["name"]: i["url"] for i in images}}
    used: dict = {}  # uploaded name -> frames that referenced it
    extract = CharacterExtractor.extract_characters

    async def cast(self, script):
        if photos:
            script = f"{script}\n\nCharacters in this story, to be listed by exactly these names: {', '.join(photos)}"
        found = [c for c in await extract(self, script) if c.name.casefold() not in {i["name"].casefold() for i in images}]
        mine = []
        for name in photos:
            match = (next((c for c in found if c.name.casefold() == name.casefold()), None)
                     or next((c for c in found if mentions(name, c.name) and c.name not in photos), None))
            if match:
                found.remove(match)
            mine.append(CharacterInScene(
                idx=len(mine), name=name, static_features="Looks exactly like the person in their reference photo",
                dynamic_features=match.dynamic_features if match else "clothing that suits the scene"))
        return mine + [c.model_copy(update={"idx": len(mine) + i}) for i, c in enumerate(found)]

    async def first_frame(self, shot, characters, portrait_urls, style):
        present = [c for c in characters if mentions(c.name, shot.visual_desc)]
        mine = pick_uploads(list(uploads), shot.visual_desc, used)
        refs = [(n, uploads[n]) for n in mine]
        refs += [(c.name, portrait_urls[c.name]) for c in present if c.name not in uploads and portrait_urls.get(c.name)]
        refs = refs[:MAX_REFERENCES]
        wearing = " ".join(f"{c.name} ({c.dynamic_features})" for c in present)
        aspect = os.environ.get("VIDEO_ASPECT") or "16:9"
        prompt = f"{shot.visual_desc}. {wearing}. Style: {style}. Cinematic composition, {aspect} aspect ratio, high quality, detailed."
        if refs:
            which = "; ".join(f"image {i} is {n}" for i, (n, _) in enumerate(refs, 1))
            try:
                return await self.image_gen.generate_image_with_reference(
                    f"{prompt} Reference images, in order: {which}. Keep each one looking exactly as in its reference image.",
                    [u for _, u in refs], aspect_ratio=aspect)
            except Exception as exc:
                print(f"Warning: reference image generation failed: {exc}")
                if mine:  # a frame without the upload is not what the user asked for
                    fail_job(f"MuAPI could not draw a shot from your uploaded picture of {', '.join(mine)}. "
                             "Upload the picture again, or try a different one.")
        return await self.image_gen.generate_image(prompt, aspect_ratio=aspect)

    CharacterExtractor.extract_characters = cast
    Script2VideoPipeline._generate_first_frame = first_frame


def upload_ask(characters: list, images: list) -> str:
    """Tells the writer and storyboard artist what the user uploaded."""
    ask = []
    if characters:
        ask.append(f"The story must include these characters, by exactly these names: {', '.join(c['name'] for c in characters)}.")
    if images:
        ask.append(f"The story must show these things, called by exactly these names: {', '.join(i['name'] for i in images)}.")
    if ask:
        ask.append("Whenever one of them is in a shot, write its exact name in the visual description.")
    return " ".join(ask)


def limit_drama(script_mode: bool, photos: dict | None = None, names: list | None = None) -> None:
    """Holds upstream's writer to MAX_SHOTS shots and MAX_PORTRAITS portraits (uploaded photos count as
    portraits), and makes sure every uploaded name is in some shot."""
    photos, names, shown = photos or {}, names or [], {}
    from agents.screenwriter import Screenwriter
    from agents.storyboard_artist import StoryboardArtist
    from pipelines.script2video import Script2VideoPipeline

    write = Screenwriter.write_script_based_on_story
    design = StoryboardArtist.design_storyboard
    portrait = Script2VideoPipeline._generate_portrait
    shots_per_scene = MAX_SHOTS if script_mode else MAX_SHOTS // MAX_SCENES
    portraits: dict = {}
    scenes_left = 1

    async def scenes(self, story, user_requirement):
        nonlocal shots_per_scene, scenes_left
        written = keep_ending(await write(self, story, user_requirement), MAX_SCENES)
        shots_per_scene = MAX_SHOTS // max(len(written), 1)
        scenes_left = len(written)
        return written

    async def shots(self, script, characters, user_requirement):
        ask = f"Use exactly {shots_per_scene} shots for this scene, instead of any other shot count, and finish the scene within them"
        nonlocal scenes_left
        made = keep_ending(await design(self, script, characters, f"{user_requirement}. {ask}"), shots_per_scene)
        scenes_left -= 1
        for s in made:
            pick_uploads(names, s.visual_desc, shown)
        if scenes_left == 0 and made:  # last chance: put what would get no frame into the emptiest shots
            for name in [n for n in names if n not in shown]:
                shot = min(made, key=lambda s: sum(mentions(n, s.visual_desc) for n in names))
                shot.visual_desc += f" {name} is clearly visible in this shot."
        return made

    async def one_portrait(self, character, style):
        if character.name in photos:
            return photos[character.name]
        # Upstream redraws every character in every scene.
        if character.name not in portraits:
            if len(portraits) >= MAX_PORTRAITS - len(photos):
                raise RuntimeError("Portrait limit reached")  # upstream carries on without one
            portraits[character.name] = asyncio.ensure_future(portrait(self, character, style))
        return await portraits[character.name]

    Screenwriter.write_script_based_on_story = scenes
    StoryboardArtist.design_storyboard = shots
    Script2VideoPipeline._generate_portrait = one_portrait


async def chosen_model(self, prompt: str, image_url: str, duration: int = 5, aspect_ratio: str = "16:9") -> str:
    """Replaces upstream's Seedance/Kling choice: calls the user's model only, with no fallback or placeholder."""
    spec = json.loads(Path(__file__).with_name("models.json").read_text())[os.environ["VIDEO_MODEL"]]
    payload = {**spec["fixed"], "prompt": prompt, spec["image_field"]: [image_url] if spec["image_list"] else image_url}
    if spec["durations"]:
        payload["duration"] = duration
    if spec["send_aspect"]:
        payload["aspect_ratio"] = aspect_ratio
    import httpx
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(f"https://api.muapi.ai/api/v1/{spec['endpoint']}", headers=self.headers, json=payload)
    if resp.status_code in (401, 403):
        raise RuntimeError("MuAPI refused this video model. Check your API key and that your account can use it.")
    resp.raise_for_status()
    data = resp.json()
    request_id = data.get("request_id") or data.get("id")
    if not request_id:
        raise ValueError(f"No request_id from {spec['endpoint']}: {data}")
    return self._extract_url(await self._poll_until_done(request_id, timeout=600))


async def main() -> None:
    import api  # upstream server/api.py; creates ./outputs in the job directory
    from tools.muapi_image_generator import MuAPIImageGenerator
    from tools.muapi_video_generator import MuAPIVideoGenerator

    MuAPIVideoGenerator.generate_video_from_image = chosen_model
    MuAPIImageGenerator.generate_image = text_image
    MuAPIImageGenerator.generate_image_with_reference = reference_image

    data = json.load(sys.stdin)
    characters, images = data.pop("characters", []), data.pop("images", [])
    req = api.GenerateRequest(**data)
    use_uploads(characters, images)
    limit_drama(req.mode == "script2video", {c["name"]: c["url"] for c in characters}, [u["name"] for u in characters + images])
    if req.mode != "script2video":
        ask = (f"The whole drama is at most {MAX_SHOTS} short shots: at most {MAX_SCENES} scenes of "
               f"{MAX_SHOTS // MAX_SCENES} shots each, and the last scene must end the story.")
        req.user_requirement = f"{req.user_requirement}\n{ask}".strip()
    req.user_requirement = f"{req.user_requirement}\n{upload_ask(characters, images)}".strip()
    queue: asyncio.Queue = asyncio.Queue()
    api.jobs["job"] = {"status": "running", "events": [], "video_url": None, "error": None, "queue": queue}
    task = asyncio.create_task(api.run_pipeline("job", req))
    with open(EVENTS, "a", encoding="utf-8") as log:
        while (event := await queue.get()) is not None:
            log.write(json.dumps(event) + "\n")
            log.flush()
    await task


if __name__ == "__main__":
    asyncio.run(main())
