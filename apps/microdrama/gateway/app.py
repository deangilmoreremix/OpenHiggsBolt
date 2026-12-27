"""Gateway in front of the unmodified upstream pipeline.

Only the SmartVideo server calls /jobs (shared bearer token); it has already checked the user's sign-in.
The browser only ever gets a signed, expiring link to the finished video.
"""
import hashlib
import hmac
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator, model_validator

ROOT = Path(os.environ.get("MICRODRAMA_DATA_DIR") or Path(tempfile.gettempdir()) / "microdrama")
RUNNER = Path(__file__).with_name("runner.py")
LINK_SECONDS = 6 * 3600
# Allowlist of image-to-video models (gen_models.mjs). The client names a model; the endpoint comes from here.
MODELS = json.loads(Path(__file__).with_name("models.json").read_text())
OLD_NAMES = {"seedance": "seedance-2-vip-image-to-video", "kling": "kling-v2.1-master-i2v"}  # saved and old clients
# Where MuAPI's upload_file puts a file. Only these are handed on; nothing here ever downloads them.
UPLOAD_HOSTS = {"cdn.muapi.ai", "d3adwkbyhxyrtq.cloudfront.net"}
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
processes: dict[str, subprocess.Popen] = {}
start_lock = threading.Lock()  # one check-and-start at a time, so two requests cannot both spend credits


class Upload(BaseModel):
    """A character photo or a reference picture the user uploaded to MuAPI from the browser."""
    name: str = Field(max_length=40)
    url: str = Field(max_length=2000)

    @field_validator("name")
    @classmethod
    def plain_name(cls, value: str) -> str:
        value = value.strip()
        if not re.fullmatch(r"\w[\w .'-]*", value):  # it goes into prompts and is matched in the storyboard
            raise ValueError("Names use letters, numbers, spaces, dots, apostrophes and hyphens")
        return value

    @field_validator("url")
    @classmethod
    def uploaded_to_muapi(cls, value: str) -> str:
        parts = urlsplit(value)
        if parts.scheme != "https" or parts.netloc not in UPLOAD_HOSTS or "\\" in value or not value.isascii() or any(c <= " " for c in value):
            raise ValueError("Pictures must be uploaded to MuAPI")
        return value


class JobRequest(BaseModel):
    owner: str = Field(min_length=1, max_length=200)
    muapi_key: str = Field(min_length=8, max_length=500)
    idea: str = Field(default="", max_length=4000)
    user_requirement: str = Field(default="", max_length=2000)
    style: str = Field(default="Cinematic", max_length=40)
    mode: str = Field(default="idea2video", pattern="^(idea2video|script2video)$")
    script: str = Field(default="", max_length=20000)
    aspect_ratio: Literal["16:9", "9:16", "1:1"] = "16:9"
    clip_seconds: int | None = None
    video_model: str = Field(default="ltx-2-19b-image-to-video", max_length=100)
    characters: list[Upload] = Field(default_factory=list, max_length=3)
    images: list[Upload] = Field(default_factory=list, max_length=3)

    @model_validator(mode="after")
    def one_thing_per_name(self):
        names = [u.name.casefold() for u in self.characters + self.images]
        if len(names) != len(set(names)):
            raise ValueError("Give each character and picture a different name")
        return self

    @model_validator(mode="after")
    def supported_by_the_model(self):
        self.video_model = OLD_NAMES.get(self.video_model, self.video_model)
        spec = MODELS.get(self.video_model)
        if not spec:
            raise ValueError("Unknown video model")
        if self.aspect_ratio not in spec["aspects"]:
            raise ValueError("This video model does not support that shape")
        if self.clip_seconds is None:
            if spec["durations"]:
                self.clip_seconds = min(spec["durations"], key=lambda d: abs(d - 5))
        elif self.clip_seconds not in spec["durations"]:
            raise ValueError("This video model does not support that clip length")
        return self


def secret() -> str:
    value = os.environ.get("MICRODRAMA_GATEWAY_TOKEN", "")
    if len(value) < 16:
        raise HTTPException(503, "Gateway token is not configured")
    return value


def server_only(authorization: str = Header(default="")) -> None:
    if not hmac.compare_digest(authorization.encode(), f"Bearer {secret()}".encode()):
        raise HTTPException(401, "Unauthorized")


def sign(job_id: str, expires: int) -> str:
    return hmac.new(secret().encode(), f"{job_id}.{expires}".encode(), hashlib.sha256).hexdigest()


def job_dir(job_id: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{32}", job_id):
        raise HTTPException(404, "Job not found")
    return ROOT / job_id


def owned(job_id: str, owner: str) -> Path:
    path = job_dir(job_id)
    if not (path / "owner").is_file() or (path / "owner").read_text() != owner:
        raise HTTPException(404, "Job not found")
    return path


def events(path: Path) -> list:
    log = path / "events.jsonl"
    if not log.is_file():
        return []
    # A line still being written has no newline yet: leave it for the next poll.
    return [json.loads(line) for line in log.read_text().split("\n")[:-1]]


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/jobs", dependencies=[Depends(server_only)])
def create(req: JobRequest):
    if not (req.script if req.mode == "script2video" else req.idea).strip():
        raise HTTPException(422, "Enter an idea or a script")
    with start_lock:
        for job_id, proc in processes.items():
            if proc.poll() is None and (ROOT / job_id / "owner").read_text() == req.owner:
                raise HTTPException(409, "You already have a drama in progress")
        job_id = uuid.uuid4().hex
        path = ROOT / job_id
        path.mkdir(parents=True)
        (path / "owner").write_text(req.owner)
        env = {k: v for k, v in os.environ.items() if k != "MICRODRAMA_GATEWAY_TOKEN"}
        env["MUAPI_KEY"] = req.muapi_key
        env["VIDEO_ASPECT"] = req.aspect_ratio
        env["CLIP_SECONDS"] = str(req.clip_seconds or 5)  # not sent to models with a fixed length
        env["VIDEO_MODEL"] = req.video_model
        env.setdefault("PORTRAIT_MODEL", "z-image-turbo")  # also draws frames that show no character
        env.setdefault("FRAME_MODEL", "flux-2-klein-4b-edit")
        proc = subprocess.Popen([sys.executable, str(RUNNER)], cwd=path, env=env, stdin=subprocess.PIPE, text=True)
        processes[job_id] = proc
    proc.stdin.write(req.model_dump_json(exclude={"owner", "muapi_key", "aspect_ratio", "clip_seconds", "video_model"}))
    proc.stdin.close()
    return {"job_id": job_id}


@app.get("/jobs/{job_id}", dependencies=[Depends(server_only)])
def status(job_id: str, owner: str):
    path = owned(job_id, owner)
    proc = processes.get(job_id)
    running = proc is not None and proc.poll() is None  # read before the log so a final event is not missed
    log = events(path)
    last = log[-1] if log else {}
    result = {"job_id": job_id, "status": "running", "stage": last.get("stage"), "message": last.get("message"),
              "progress": max((e.get("progress", 0) for e in log), default=0),
              "log": [e["message"] for e in log if e.get("message")][-60:]}
    if last.get("type") == "complete":
        expires = int(time.time()) + LINK_SECONDS
        result |= {"status": "completed", "video_path": f"/jobs/{job_id}/video?exp={expires}&sig={sign(job_id, expires)}"}
    elif last.get("type") == "error":
        result |= {"status": "failed", "error": last.get("message")}
    elif not running:
        result |= {"status": "failed", "error": "The job stopped before it finished"}
    return result


@app.get("/jobs/{job_id}/video")
def video(job_id: str, exp: int, sig: str):
    if exp < time.time() or not hmac.compare_digest(sig.encode(), sign(job_id, exp).encode()):
        raise HTTPException(403, "Link expired")
    for event in events(job_dir(job_id)):
        if event.get("type") == "complete":
            file = job_dir(job_id) / event["video_url"].lstrip("/")
            return FileResponse(file, media_type="video/mp4", filename="microdrama.mp4")
    raise HTTPException(404, "Not ready")
