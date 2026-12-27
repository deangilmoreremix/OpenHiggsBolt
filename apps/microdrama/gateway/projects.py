"""Step-by-step projects: the routes in ../STUDIO_API.md."""
import hmac
import json
import os
import re
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

import muapi
import store

ACTIONS = Path(__file__).with_name("actions.py")
ID = re.compile(r"[0-9a-f]{32}")
ESTIMATE_SECONDS = 6  # the Netlify proxy gives up after 9
WARM_SECONDS = 30  # well inside beam_app.py's keep_warm_seconds
processes: dict[str, subprocess.Popen] = {}
lock = threading.RLock()  # every read-change-write of a project, and check-and-start of an action


def stay_warm(proc: subprocess.Popen, request: Request) -> None:
    """Beam stops an idle container, which would kill a paid step once the user leaves the page.

    While the step runs, call our own public address so the container counts as in use.
    """
    host = request.headers.get("host", "")
    url = os.environ.get("MICRODRAMA_PUBLIC_URL", "").rstrip("/")
    if not url and host.split(":")[0] not in ("", "localhost", "127.0.0.1", "testserver"):
        url = f"https://{host}"
    if not url:
        return

    def ping() -> None:
        while proc.poll() is None:
            try:
                httpx.get(f"{url}/health", timeout=10)
            except httpx.HTTPError:
                pass
            time.sleep(WARM_SECONDS)

    threading.Thread(target=ping, daemon=True).start()


class Settings(BaseModel):
    mode: Literal["idea2video", "script2video"] = "idea2video"
    idea: str = Field(default="", max_length=4000)
    script: str = Field(default="", max_length=20000)
    title: str = Field(default="", max_length=200)
    style: str = Field(default="Cinematic", max_length=40)
    notes: str = Field(default="", max_length=2000)
    aspect_ratio: Literal["16:9", "9:16", "1:1"] = "16:9"
    clip_seconds: Literal[5, 10] = 5
    video_model: Literal["seedance", "kling"] = "seedance"


# Items sent by clients. Media URLs, status and error are not fields here, so they are ignored.
class Scene(BaseModel):
    id: str = ""
    title: str = Field(default="", max_length=200)
    script: str = Field(default="", max_length=20000)


class Asset(BaseModel):
    id: str = ""
    kind: Literal["character", "scene", "prop"] = "character"
    name: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=4000)
    outfit: str = Field(default="", max_length=2000)
    voice_id: str = Field(default="", max_length=100)


class Shot(BaseModel):
    id: str = ""
    scene_id: str = ""
    visual: str = Field(default="", max_length=4000)
    motion: str = Field(default="", max_length=2000)
    audio: str = Field(default="", max_length=2000)
    speaker: str = Field(default="", max_length=200)
    dialogue: str = Field(default="", max_length=2000)
    asset_ids: list[str] = Field(default_factory=list, max_length=20)


class Create(BaseModel):
    owner: str = Field(min_length=1, max_length=200)
    settings: Settings = Field(default_factory=Settings)


class Patch(BaseModel):
    owner: str = Field(min_length=1, max_length=200)
    settings: dict | None = None
    story: str | None = Field(default=None, max_length=20000)
    scenes: list[Scene] | None = Field(default=None, max_length=50)
    assets: list[Asset] | None = Field(default=None, max_length=200)
    shots: list[Shot] | None = Field(default=None, max_length=300)


class Paid(BaseModel):
    owner: str = Field(min_length=1, max_length=200)
    muapi_key: str = Field(min_length=8, max_length=500)
    action: Literal["script", "rewrite", "assets", "images", "storyboard", "frames", "videos", "voices", "lipsync", "export"]
    ids: list[str] | None = Field(default=None, max_length=300)
    instruction: str = Field(default="", max_length=2000)
    skip_missing: bool = False


def gateway():
    import app  # app.py imports this module, so look it up late (it owns the data root and the token)
    return app


def root() -> Path:
    return gateway().ROOT / "projects"


def alive(pid: str) -> bool:
    proc = processes.get(pid)
    return proc is not None and proc.poll() is None


def owned(pid: str, owner: str) -> tuple[Path, dict]:
    """Call while holding the lock."""
    path = root() / pid
    if not ID.fullmatch(pid) or not (path / "project.json").is_file():
        raise HTTPException(404, "Project not found")
    running = alive(pid)  # read before the file so a finished action is not reported as stopped
    project = store.load(path)
    if project["owner"] != owner:
        raise HTTPException(404, "Project not found")
    if project["task"]["running"] and not running:
        project["task"] |= {"running": False, "error": "The action stopped before it finished"}
        store.save(path, project)
    return path, project


def media_sig(pid: str, name: str, expires: int) -> str:
    return gateway().sign(f"{pid}/{name}", expires)


def view(project: dict) -> dict:
    pid = project["id"]
    expires = (int(time.time()) // 3600 + 7) * 3600  # stable for an hour, so polling does not reload players

    def shown(item: dict) -> dict:
        out = {k: v for k, v in item.items() if k not in ("errors", "pending")}
        for field in (*store.MEDIA, "srt_url"):
            if out.get(field):
                out[field] = f"/media/{pid}/{out[field]}?exp={expires}&sig={media_sig(pid, out[field], expires)}"
        return out

    out = {k: v for k, v in project.items() if k != "owner"}
    out["assets"] = [shown(a) for a in project["assets"]]
    out["shots"] = [shown(s) for s in project["shots"]]
    out["export"] = shown(project["export"])
    return out


def server_only(authorization: str = Header(default="")) -> None:
    gateway().server_only(authorization)


router = APIRouter()
AUTH = [Depends(server_only)]


@router.post("/projects", dependencies=AUTH)
def create(req: Create):
    now, pid = int(time.time()), store.new_id()
    project = {"id": pid, "owner": req.owner, "created": now, "updated": now, "settings": req.settings.model_dump(),
               "story": "", "scenes": [], "assets": [], "shots": [],
               "task": {"action": None, "running": False, "message": "", "done": 0, "total": 0, "error": None}}
    store.clear_export(project)
    path = root() / pid
    path.mkdir(parents=True)
    store.save(path, project)
    return view(project)


@router.get("/projects", dependencies=AUTH)
def listing(owner: str):
    found = []
    for file in root().glob("*/project.json"):
        p = json.loads(file.read_text(encoding="utf-8"))
        if p["owner"] == owner:
            s = p["settings"]
            found.append({"id": p["id"], "title": s["title"] or (s["idea"] or s["script"])[:60] or "Untitled",
                          "updated": p["updated"]})
    return {"projects": sorted(found, key=lambda x: x["updated"], reverse=True)}


@router.get("/projects/{pid}", dependencies=AUTH)
def read(pid: str, owner: str):
    with lock:
        return view(owned(pid, owner)[1])


def merge(old_items: list, new_items: list, blank: dict) -> list[tuple[dict, dict | None]]:
    """(item, previous) pairs: the list is replaced, and each item keeps what it had under the same id."""
    old = {x["id"]: x for x in old_items}
    out, seen = [], set()
    for sent in new_items:
        fields = sent.model_dump(exclude_unset=True)
        iid = fields.get("id", "")
        if not re.fullmatch(r"[\w-]{1,64}", iid) or iid in seen:
            iid = store.new_id()
        seen.add(iid)
        previous = old.get(iid)
        base = previous or {**sent.model_dump(), **blank, "errors": {}}
        item = {**base, **fields, "id": iid, "errors": dict(base.get("errors", {}))}
        if "pending" in base:
            item["pending"] = dict(base["pending"])
        out.append((item, previous))
    return out


@router.patch("/projects/{pid}", dependencies=AUTH)
def patch(pid: str, req: Patch):
    with lock:
        path, project = owned(pid, req.owner)
        if project["task"]["running"]:
            raise HTTPException(409, "Wait for the current step to finish")
        before = json.dumps(project, sort_keys=True)
        if req.settings is not None:
            try:
                project["settings"] = Settings(**{**project["settings"], **req.settings}).model_dump()
            except ValueError as e:
                raise HTTPException(422, "Invalid settings") from e
        if req.story is not None:
            project["story"] = req.story
        if req.scenes is not None:
            project["scenes"] = [{k: item[k] for k in ("id", "title", "script")}
                                 for item, _ in merge(project["scenes"], req.scenes, {})]
            kept = {s["id"] for s in project["scenes"]}
            project["shots"] = [s for s in project["shots"] if s["scene_id"] in kept]
        revoiced, renamed = set(), {}
        if req.assets is not None:
            assets = []
            for item, old in merge(project["assets"], req.assets, {"image_url": None}):
                if old and (item["description"], item["outfit"]) != (old["description"], old["outfit"]):
                    store.clear(item, "image_url")
                if old and item["voice_id"] != old["voice_id"]:
                    revoiced.add(item["name"].strip().lower())
                if old and item["kind"] == "character" and old["name"].strip() and item["name"].strip() and item["name"] != old["name"]:
                    renamed[old["name"].strip().lower()] = item["name"]
                assets.append(store.refresh(item))
            project["assets"] = assets
        if req.shots is not None:
            shots = []
            blank = {f: None for f in ("frame_url", "video_url", "voice_url", "lipsync_url")}
            for item, old in merge(project["shots"], req.shots, blank):
                def changed(*keys):
                    return old is not None and any(item[k] != old[k] for k in keys)
                if changed("visual", "asset_ids"):
                    store.clear(item, "frame_url", "video_url", "lipsync_url")
                if changed("motion", "audio"):
                    store.clear(item, "video_url", "lipsync_url")
                if changed("dialogue", "speaker"):
                    store.clear(item, "voice_url", "lipsync_url")
                if changed("visual"):
                    item["errors"].pop("storyboard", None)
                shots.append(store.refresh(item))
            project["shots"] = shots
        for shot in project["shots"]:
            # Speakers are named, so a renamed character keeps their lines (and their voice).
            shot["speaker"] = renamed.get(shot["speaker"].strip().lower(), shot["speaker"])
            if shot["speaker"].strip().lower() in revoiced:
                store.clear(shot, "voice_url", "lipsync_url")
        if json.dumps(project, sort_keys=True) != before:
            store.clear_export(project)
            project["updated"] = int(time.time())
            store.save(path, project)
        return view(project)


@router.post("/projects/{pid}/actions", dependencies=AUTH, status_code=202)
def act(pid: str, req: Paid, request: Request):
    with lock:
        path, project = owned(pid, req.owner)
        for other in list(processes):
            running = alive(other) and store.load(root() / other)
            # A finished action's process may still be exiting, so its task flag decides too.
            if running and running["owner"] == req.owner and running["task"]["running"]:
                raise HTTPException(409, "You already have a step in progress")
        s = project["settings"]
        if req.action == "script" and not (s["script"] if s["mode"] == "script2video" else s["idea"]).strip():
            raise HTTPException(422, "Enter an idea or a script")
        if req.action == "rewrite" and not store.select(project, "rewrite", req.ids):
            raise HTTPException(422, "Choose a scene to rewrite")
        if req.action == "export":
            missing = store.missing_clips(project)
            if missing and not req.skip_missing:
                raise HTTPException(422, "Missing clips: " + ", ".join(m["label"] for m in missing))
            if not any(x.get("video_url") for x in project["shots"]):
                raise HTTPException(422, "There are no clips to export")
        project["task"] = {"action": req.action, "running": True, "message": "Working...", "done": 0, "total": 0, "error": None}
        project["updated"] = int(time.time())
        store.save(path, project)
        env = {k: v for k, v in os.environ.items() if k not in ("MICRODRAMA_GATEWAY_TOKEN", "MUAPI_DEMO_MODE")}
        env["MUAPI_KEY"] = req.muapi_key
        proc = subprocess.Popen([sys.executable, str(ACTIONS)], cwd=path, env=env, stdin=subprocess.PIPE, text=True)
        processes[pid] = proc
        stay_warm(proc, request)
        proc.stdin.write(req.model_dump_json(include={"action", "ids", "instruction"}))
        proc.stdin.close()
        return view(project)


def price(client: httpx.Client, deadline: float, key: str, model: str, inputs: dict) -> float | None:
    left = deadline - time.monotonic()
    if left <= 0:
        return None
    try:
        resp = client.post(f"{muapi.BASE}/models/{model}/estimate-cost", headers={"x-api-key": key}, json=inputs,
                           timeout=left)
        resp.raise_for_status()
        cost = resp.json().get("cost")
    except (httpx.HTTPError, ValueError, AttributeError):
        return None
    return float(cost) if isinstance(cost, (int, float)) and not isinstance(cost, bool) and cost >= 0 else None


@router.post("/projects/{pid}/estimate", dependencies=AUTH)
def estimate(pid: str, req: Paid):
    with lock:
        project = owned(pid, req.owner)[1]
    items = store.select(project, req.action, req.ids)
    calls = muapi.calls_per_item(project, req.action)
    if not calls:
        return {"total": 0, "items": len(items), "unpriced": 0}
    deadline = time.monotonic() + ESTIMATE_SECONDS
    # In parallel: a large project has hundreds of items. Whatever is not priced in time is reported as unpriced.
    with httpx.Client() as client, ThreadPoolExecutor(16) as pool:
        prices = list(pool.map(
            lambda x: price(client, deadline, req.muapi_key, *muapi.estimate_request(project, req.action, x)), items))
    known = [p * calls for p in prices if p is not None]
    total = round(sum(known), 4) if known or not items else None
    return {"total": total, "items": len(items), "unpriced": len(items) - len(known)}


@router.get("/media/{pid}/{name}")
def media(pid: str, name: str, exp: int, sig: str):
    if exp < time.time() or not hmac.compare_digest(sig.encode(), media_sig(pid, name, exp).encode()):
        raise HTTPException(403, "Link expired")
    file = root() / pid / "media" / name
    if not ID.fullmatch(pid) or not re.fullmatch(r"[0-9a-f]{32}\.\w+", name) or not file.is_file():
        raise HTTPException(404, "Not found")
    disposition = "attachment" if name.endswith(".srt") else "inline"
    return FileResponse(file, filename=name, content_disposition_type=disposition)
