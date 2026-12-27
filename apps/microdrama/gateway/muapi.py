"""The MuAPI requests upstream does not cover, and the request bodies used for price estimates."""
import mimetypes
import os
from pathlib import Path

import httpx

from store import VOICES

BASE = "https://api.muapi.ai/api/v1"
VOICE_MODEL = "minimax-speech-2.6-turbo"
LIPSYNC_MODEL = "latentsync-video"


def model(name: str) -> str:
    """Same model names and overrides as upstream's tools."""
    env, default = {"portrait": ("PORTRAIT_MODEL", "bytedance-seedream-v4.5"), "frame": ("FRAME_MODEL", "nano-banana-2-edit"),
                    "seedance": ("SEEDANCE_MODEL", "seedance-2-vip-image-to-video"),
                    "kling": ("KLING_MODEL", "kling-v2.1-master-i2v"), "llm": ("LLM_MODEL", "claude-sonnet-4-6")}[name]
    return os.environ.get(env, default)


async def upload(path: Path, key: str) -> str:
    """Upload a stored file so MuAPI can read it (upstream's uploader handles images only)."""
    kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    async with httpx.AsyncClient(timeout=120) as client:
        resp = await client.post(f"{BASE}/upload_file", headers={"x-api-key": key},
                                 files={"file": (path.name, path.read_bytes(), kind)})
        resp.raise_for_status()
        data = resp.json()
    url = data.get("url") or data.get("file_url") or (data.get("data") or {}).get("url")
    if not url:
        raise ValueError("MuAPI upload returned no URL")
    return url


def speaker_voice(project: dict, shot: dict) -> str:
    name = shot.get("speaker", "").strip().lower()
    for asset in project["assets"]:
        if asset["kind"] == "character" and asset["name"].strip().lower() == name and asset.get("voice_id"):
            return asset["voice_id"]
    return VOICES[0]


def calls_per_item(project: dict, action: str) -> int:
    """How many model calls actions.py makes for one item, so an estimate is not half the price."""
    if action == "script":
        return 0 if project["settings"]["mode"] == "script2video" else 2
    return 2 if action in ("assets", "storyboard") else 1


def estimate_request(project: dict, action: str, item: dict) -> tuple[str, dict]:
    """(model, inputs) for one paid call. Media inputs MuAPI cannot reach are left out; prices are never guessed."""
    s = project["settings"]
    aspect = s["aspect_ratio"]
    if action == "images":
        shape = {"character": "2:3", "scene": aspect, "prop": "1:1"}[item["kind"]]
        return model("portrait"), {"prompt": item["description"] or item["name"], "aspect_ratio": shape, "quality": "high"}
    if action == "frames":
        if item.get("asset_ids"):
            return model("frame"), {"prompt": item["visual"], "aspect_ratio": aspect, "resolution": "2k"}
        return model("portrait"), {"prompt": item["visual"], "aspect_ratio": aspect, "quality": "high"}
    if action == "videos":
        return model(s["video_model"]), {"prompt": f"{item['motion']}. {item['audio']}",
                                         "duration": s["clip_seconds"], "aspect_ratio": aspect}
    if action == "voices":
        return VOICE_MODEL, {"prompt": item["dialogue"], "voice_id": speaker_voice(project, item)}
    if action == "lipsync":
        return LIPSYNC_MODEL, {}
    return model("llm"), {"prompt": item.get("script") or s["script"] or s["idea"] or project["story"]}
