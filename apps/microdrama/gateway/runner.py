"""Runs ONE upstream MicroDrama job in its own process.

Upstream reads MUAPI_KEY from the environment, so a process per job gives every user their own key
without editing upstream. Progress events are appended to events.jsonl in the job directory (cwd).
"""
import asyncio
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, os.environ.get("MICRODRAMA_UPSTREAM") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "upstream", "server"))


MAX_SHOTS = 6  # a whole drama, so at most 6 video clips
MAX_SCENES = 3
MAX_PORTRAITS = 3
# z-image-turbo takes a size, not a shape (multiples of 16, inside its 256-1536 range).
SIZES = {"16:9": (1280, 720), "9:16": (720, 1280), "1:1": (1024, 1024), "2:3": (832, 1248)}
EVENTS = "events.jsonl"


def keep_ending(items: list, limit: int) -> list:
    """Cuts a list to the limit but keeps its last item, which closes the story."""
    return items if len(items) <= limit else items[:limit - 1] + items[-1:]


def refuse_images() -> None:
    """Ends the whole job. Upstream would swallow an exception here (no portrait, another frame, next scene)
    and go on spending credits."""
    with open(EVENTS, "a", encoding="utf-8") as log:
        log.write(json.dumps({"type": "error", "progress": -1, "message": "MuAPI refused the image model. Check your API key and that your account can use it."}) + "\n")
    os._exit(1)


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
            refuse_images()
        raise


async def text_image(self, prompt: str, aspect_ratio: str = "1:1") -> str:
    model = os.environ["PORTRAIT_MODEL"]
    if model == "z-image-turbo":
        width, height = SIZES[aspect_ratio]
        return await image(self, model, {"prompt": prompt, "width": width, "height": height})
    return await image(self, model, {"prompt": prompt, "aspect_ratio": aspect_ratio, "quality": "high"})


async def reference_image(self, prompt: str, reference_url: str, aspect_ratio: str = "16:9") -> str:
    model = os.environ["FRAME_MODEL"]
    payload = {"prompt": prompt, "images_list": [reference_url], "aspect_ratio": aspect_ratio}
    if model != "flux-2-klein-4b-edit":
        payload["resolution"] = "2k"
    return await image(self, model, payload)


def limit_drama(script_mode: bool) -> None:
    """Holds upstream's writer to MAX_SHOTS shots and MAX_PORTRAITS portraits."""
    from agents.screenwriter import Screenwriter
    from agents.storyboard_artist import StoryboardArtist
    from pipelines.script2video import Script2VideoPipeline

    write = Screenwriter.write_script_based_on_story
    design = StoryboardArtist.design_storyboard
    portrait = Script2VideoPipeline._generate_portrait
    shots_per_scene = MAX_SHOTS if script_mode else MAX_SHOTS // MAX_SCENES
    portraits: dict = {}

    async def scenes(self, story, user_requirement):
        nonlocal shots_per_scene
        written = keep_ending(await write(self, story, user_requirement), MAX_SCENES)
        shots_per_scene = MAX_SHOTS // max(len(written), 1)
        return written

    async def shots(self, script, characters, user_requirement):
        ask = f"Use exactly {shots_per_scene} shots for this scene, instead of any other shot count, and finish the scene within them"
        return keep_ending(await design(self, script, characters, f"{user_requirement}. {ask}"), shots_per_scene)

    async def one_portrait(self, character, style):
        # Upstream redraws every character in every scene.
        if character.name not in portraits:
            if len(portraits) >= MAX_PORTRAITS:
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

    req = api.GenerateRequest(**json.load(sys.stdin))
    limit_drama(req.mode == "script2video")
    if req.mode != "script2video":
        ask = (f"The whole drama is at most {MAX_SHOTS} short shots: at most {MAX_SCENES} scenes of "
               f"{MAX_SHOTS // MAX_SCENES} shots each, and the last scene must end the story.")
        req.user_requirement = f"{req.user_requirement}\n{ask}".strip()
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
