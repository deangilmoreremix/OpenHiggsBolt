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
    from tools.muapi_video_generator import MuAPIVideoGenerator

    MuAPIVideoGenerator.generate_video_from_image = chosen_model

    req = api.GenerateRequest(**json.load(sys.stdin))
    queue: asyncio.Queue = asyncio.Queue()
    api.jobs["job"] = {"status": "running", "events": [], "video_url": None, "error": None, "queue": queue}
    task = asyncio.create_task(api.run_pipeline("job", req))
    with open("events.jsonl", "a", encoding="utf-8") as log:
        while (event := await queue.get()) is not None:
            log.write(json.dumps(event) + "\n")
            log.flush()
    await task


if __name__ == "__main__":
    asyncio.run(main())
