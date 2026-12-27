"""Project files on disk, and the rules both the web process and the action process follow."""
import json
import os
import uuid
from pathlib import Path

VOICES = ("English_expressive_narrator", "English_radiant_girl", "English_magnetic_voiced_man",
          "English_compelling_lady1", "English_Trustworth_Man", "English_CalmWoman", "English_Gentle-voiced_man",
          "English_Graceful_Lady", "English_Diligent_Man", "English_PlayfulGirl")
MEDIA = ("image_url", "frame_url", "video_url", "voice_url", "lipsync_url")
# Which step made which media field (errors are kept per step, so one step's success never hides another's failure).
STEP = {"image_url": "images", "frame_url": "frames", "video_url": "videos", "voice_url": "voices", "lipsync_url": "lipsync"}


def new_id() -> str:
    return uuid.uuid4().hex


def load(path: Path) -> dict:
    return json.loads((path / "project.json").read_text(encoding="utf-8"))


def save(path: Path, project: dict) -> None:
    temp = path / f"project.{os.getpid()}.tmp"
    temp.write_text(json.dumps(project), encoding="utf-8")
    os.replace(temp, path / "project.json")


def refresh(item: dict) -> dict:
    errors = item.setdefault("errors", {})
    item["error"] = "; ".join(errors.values()) or None
    item["status"] = "failed" if errors else "ready" if any(item.get(f) for f in MEDIA) else "empty"
    return item


def clear(item: dict, *fields: str) -> None:
    for field in fields:
        item[field] = None
        item.get("errors", {}).pop(STEP[field], None)
        item.get("pending", {}).pop(STEP[field], None)  # a paid job made from the old inputs
    refresh(item)


def clear_export(project: dict) -> None:
    project["export"] = {"video_url": None, "srt_url": None, "skipped": []}


def ordered_shots(project: dict) -> list:
    order = {s["id"]: i for i, s in enumerate(project["scenes"])}
    return sorted(project["shots"], key=lambda s: order.get(s["scene_id"], len(order)))  # stable within a scene


def missing_clips(project: dict) -> list:
    """What an export would have to leave out."""
    number = {s["id"]: i + 1 for i, s in enumerate(project["scenes"])}
    out, counts = [], {}
    for shot in ordered_shots(project):
        n = number.get(shot["scene_id"], "?")
        counts[n] = counts.get(n, 0) + 1
        if not shot.get("video_url"):
            out.append({"id": shot["id"], "label": f"Scene {n}, shot {counts[n]}"})
    return out + [{"id": i, "label": f"Scene {n} (no shots)"} for i, n in number.items() if n not in counts]


def select(project: dict, action: str, ids: list | None) -> list:
    """The items an action works on: the named ones, else every item still missing its output."""
    if action in ("images", "frames", "videos", "voices", "lipsync"):
        items = project["assets"] if action == "images" else ordered_shots(project)
        if action == "voices":
            items = [s for s in items if s.get("dialogue", "").strip()]
        if action == "lipsync":
            items = [s for s in items if s.get("video_url") and s.get("voice_url")]
        field = {"images": "image_url", "frames": "frame_url", "videos": "video_url",
                 "voices": "voice_url", "lipsync": "lipsync_url"}[action]
        return [x for x in items if (x["id"] in ids if ids else not x.get(field))]
    if action == "storyboard":
        done = {s["scene_id"] for s in project["shots"] if s.get("visual")}
        return [s for s in project["scenes"] if (s["id"] in ids if ids else s["id"] not in done)]
    if action == "rewrite":
        return [s for s in project["scenes"] if s["id"] in (ids or [])[:1]]
    return [] if action == "export" else [project]  # script, assets: one LLM job
