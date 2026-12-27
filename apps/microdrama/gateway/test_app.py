"""python -m pytest apps/microdrama/gateway  (runs the real upstream pipeline with MuAPI faked)"""
import io
import json
import os
import textwrap
import time
from concurrent.futures import ThreadPoolExecutor

os.environ["MICRODRAMA_GATEWAY_TOKEN"] = "t" * 32

import app as gateway
import pytest
from fastapi.testclient import TestClient

AUTH = {"Authorization": "Bearer " + "t" * 32}
FAKE = textwrap.dedent('''
    import os, sys
    sys.path.insert(0, os.environ["REAL_UPSTREAM"])
    import tools.muapi_llm as llm, tools.muapi_image_generator as img, tools.muapi_video_generator as vid
    import tools.muapi_uploader as up, utils.video as uv
    async def complete(self, prompt, system_prompt=None, timeout=120, fallback=None):
        assert self.api_key == "user-key-123"
        with open(os.environ["LLM_CALLS"], "a") as log:
            log.write(json.dumps(prompt) + "\\n")
        if os.environ.get("SHOTS"):
            role = system_prompt or ""
            if "casting" in role:
                return os.environ["CAST_JSON"]
            if "storyboard" in role:
                shots = json.loads(os.environ["SHOTS"])
                return json.dumps({"shots": [{"idx": i, "visual_desc": v, "motion_desc": "m%d" % i, "audio_desc": "a"} for i, v in enumerate(shots)]})
            if "scene scripts" in role:
                return json.dumps({"scenes": [{"script": "one"}]})
            return "story"
        if not os.environ.get("BIG_STORY"):
            return fallback or "story"
        # A writer that ignores the limit: 5 scenes, 6 shots a scene, 5 characters.
        role = system_prompt or ""
        if "casting" in role:
            names = ["Maya", "Ben", "Cleo", "Dan", "Eve"]
            return json.dumps({"characters": [{"idx": i, "name": n, "static_features": "s", "dynamic_features": "d"} for i, n in enumerate(names)]})
        if "storyboard" in role:
            return json.dumps({"shots": [{"idx": i, "visual_desc": "Maya walks", "motion_desc": "m%d" % i, "audio_desc": "a"} for i in range(6)]})
        if "scene scripts" in role:
            return json.dumps({"scenes": [{"script": "SCENE%d" % i} for i in range(5)]})
        return "story"
    async def url(*a, **k): return "https://api.muapi.ai/x.png"
    import httpx, json
    # The video call is NOT faked at class level: the gateway's override runs and only the network is.
    def answer(request):
        with open(os.environ["CALLS"], "a") as log:
            body = json.loads(request.content) if request.content else None
            log.write(json.dumps([request.method, str(request.url), request.headers.get("x-api-key"), body]) + "\\n")
        refused = os.environ.get("MUAPI_REFUSE", "") in str(request.url)
        status = int(os.environ.get("MUAPI_STATUS", "200")) if refused else 200
        if os.environ.get("MUAPI_FAIL_EDIT") and request.method == "POST" and str(request.url).endswith("klein-4b-edit"):
            return httpx.Response(500, json={})
        if request.method == "POST":
            return httpx.Response(status, json={"request_id": "r1"})
        return httpx.Response(200, json={"status": "completed", "outputs": ["https://api.muapi.ai/x.mp4"]})
    client = httpx.AsyncClient
    httpx.AsyncClient = lambda *a, **k: client(*a, transport=httpx.MockTransport(answer), **k)
    vid.POLL_INTERVAL = 0.01
    async def download(u, dest):
        open(dest, "wb").write(b"mp4"); return dest
    async def concat(paths, out):
        open(out, "wb").write(b"final"); return out
    llm.MuAPILLM.complete = complete
    img.POLL_INTERVAL = 0.01
    up.upload_image_from_url = url
    uv.download_video, uv.concatenate_videos = download, concat
''')


def run_job(tmp_path, monkeypatch, **fields):
    """Runs one job to its end; returns (client, job id, final state, MuAPI video calls)."""
    real = os.path.join(os.path.dirname(__file__), "..", "upstream", "server")
    # sitecustomize runs in the job process before the runner imports upstream, so its MuAPI calls are faked.
    (tmp_path / "sitecustomize.py").write_text(FAKE)
    monkeypatch.setenv("PYTHONPATH", str(tmp_path))
    monkeypatch.setenv("REAL_UPSTREAM", os.path.abspath(real))
    monkeypatch.setenv("CALLS", str(tmp_path / "calls"))
    monkeypatch.setenv("LLM_CALLS", str(tmp_path / "llm"))
    monkeypatch.delenv("PORTRAIT_MODEL", raising=False)
    monkeypatch.delenv("FRAME_MODEL", raising=False)
    monkeypatch.setattr(gateway, "ROOT", tmp_path / "jobs")
    monkeypatch.setattr(gateway, "processes", {})
    client = TestClient(gateway.app)
    body = {"owner": "u1", "muapi_key": "user-key-123", "idea": "a signal", **fields}
    job = client.post("/jobs", headers=AUTH, json=body).json()["job_id"]
    for _ in range(200):
        state = client.get(f"/jobs/{job}?owner=u1", headers=AUTH).json()
        if state["status"] != "running":
            break
        time.sleep(0.2)
    calls = tmp_path / "calls"
    return client, job, state, [json.loads(line) for line in calls.read_text().splitlines()] if calls.exists() else []


IMAGE_MODELS = ("z-image-turbo", "flux-2-klein-4b-edit")


def posts(calls, *models):
    """The bodies POSTed to these models."""
    return [body for method, url, _, body in calls if method == "POST" and url.rsplit("/", 1)[1] in models]


def videos(calls):
    return [c for c in calls if c[0] == "POST" and c[1].rsplit("/", 1)[1] not in IMAGE_MODELS]


def test_job_runs_upstream_with_the_users_key_and_chosen_model(tmp_path, monkeypatch):
    client, job, state, calls = run_job(tmp_path, monkeypatch, aspect_ratio="9:16", clip_seconds=10, video_model="kling-v2.1-master-i2v")
    assert state["status"] == "completed", state
    assert client.get(f"/jobs/{job}?owner=someone-else", headers=AUTH).status_code == 404
    assert client.get(state["video_path"]).content == b"final"
    assert "Developing story..." in state["log"]
    assert client.get(f"/jobs/{job}/video?exp=9999999999&sig=bad").status_code == 403
    method, url, key, body = videos(calls)[0]
    assert (method, url, key) == ("POST", "https://api.muapi.ai/api/v1/kling-v2.1-master-i2v", "user-key-123")
    assert body["image_url"].startswith("https://") and body["prompt"]
    assert (body["duration"], body["aspect_ratio"]) == (10, "9:16")


@pytest.mark.parametrize("sent,endpoint", [(None, "ltx-2-19b-image-to-video"), ("seedance", "seedance-2-vip-image-to-video"), ("kling", "kling-v2.1-master-i2v")])
def test_default_and_old_model_names(tmp_path, monkeypatch, sent, endpoint):
    _, _, state, calls = run_job(tmp_path, monkeypatch, **({"video_model": sent} if sent else {}))
    assert state["status"] == "completed", state
    assert videos(calls)[0][1].endswith("/" + endpoint)
    body = videos(calls)[0][3]
    if not sent:  # the cheap default: 720p, 5 seconds, shaped by its 16:9 frame
        assert (body["resolution"], body["duration"]) == ("720p", 5)
    if sent == "seedance":
        assert isinstance(body["images_list"], list) and body["duration"] == 5


@pytest.mark.parametrize("aspect,size", [("16:9", (1280, 720)), ("9:16", (720, 1280)), ("1:1", (1024, 1024))])
def test_cheap_image_models_get_only_what_their_schema_takes(tmp_path, monkeypatch, aspect, size):
    monkeypatch.setenv("BIG_STORY", "1")
    _, _, state, calls = run_job(tmp_path, monkeypatch, aspect_ratio=aspect)
    assert state["status"] == "completed", state
    portraits = posts(calls, "z-image-turbo")
    assert portraits and all(set(b) == {"prompt", "width", "height"} and (b["width"], b["height"]) == (832, 1248) for b in portraits)
    frames = posts(calls, "flux-2-klein-4b-edit")
    assert frames and all(set(b) == {"prompt", "images_list", "aspect_ratio"} and b["aspect_ratio"] == aspect for b in frames)


def test_a_frame_without_a_reference_is_drawn_in_the_video_shape(tmp_path, monkeypatch):
    # The default story's first shot names no character.
    _, _, state, calls = run_job(tmp_path, monkeypatch)
    assert state["status"] == "completed", state
    assert (1280, 720) in [(b["width"], b["height"]) for b in posts(calls, "z-image-turbo")]


@pytest.mark.parametrize("mode,scenes", [("idea2video", 3), ("script2video", 1)])
def test_a_drama_is_at_most_six_shots_and_three_portraits(tmp_path, monkeypatch, mode, scenes):
    monkeypatch.setenv("BIG_STORY", "1")
    _, _, state, calls = run_job(tmp_path, monkeypatch, mode=mode, script="INT. BAKERY")
    assert state["status"] == "completed", state
    assert len(videos(calls)) == 6
    assert len(posts(calls, "flux-2-klein-4b-edit")) == 6
    assert len(posts(calls, "z-image-turbo")) == 3  # portraits are made once, not once per scene
    prompts = [json.loads(line) for line in (tmp_path / "llm").read_text().splitlines()]
    boards = [p for p in prompts if p.startswith("Design a storyboard")]
    assert len(boards) == scenes
    assert all(f"exactly {6 // scenes} shot" in p for p in boards)
    motions = [body["prompt"].split(".")[0] for _, _, _, body in videos(calls)]
    assert motions.count("m5") == scenes  # each scene keeps the writer's closing shot
    if mode == "idea2video":
        assert [p.split("Scene Script:\n")[1].split("\n")[0] for p in boards] == ["SCENE0", "SCENE1", "SCENE4"]
        assert all("at most 3 scenes" in p for p in prompts if p.startswith(("Develop a story", "Based on this story")))


@pytest.mark.parametrize("status", [401, 403])
@pytest.mark.parametrize("model", IMAGE_MODELS)
def test_a_refused_image_model_fails_the_job_without_placeholders(tmp_path, monkeypatch, status, model):
    monkeypatch.setenv("BIG_STORY", "1")
    monkeypatch.setenv("MUAPI_STATUS", str(status))
    monkeypatch.setenv("MUAPI_REFUSE", "/" + model)
    _, _, state, calls = run_job(tmp_path, monkeypatch)
    assert state["status"] == "failed", state
    assert "image model" in state["error"] and "video_path" not in state
    assert not videos(calls)


@pytest.mark.parametrize("status", [401, 403, 500])
def test_a_refused_or_failed_model_fails_the_job_without_another_model(tmp_path, monkeypatch, status):
    monkeypatch.setenv("MUAPI_STATUS", str(status))
    monkeypatch.setenv("MUAPI_REFUSE", "-to-video")
    _, _, state, calls = run_job(tmp_path, monkeypatch, video_model="seedance-2-vip-image-to-video")
    assert state["status"] == "failed", state
    assert "video_path" not in state
    assert {url for _, url, _, _ in videos(calls)} == {"https://api.muapi.ai/api/v1/seedance-2-vip-image-to-video"}


@pytest.mark.parametrize("fields", [
    {"video_model": "not-a-model"},
    {"video_model": "https://evil.example/x"},
    {"video_model": "seedance-2.5-omni-reference"},
    {"video_model": "kling-v2.1-master-i2v", "clip_seconds": 7},
    {"video_model": "veo3-image-to-video", "aspect_ratio": "1:1"},
    {"aspect_ratio": "4:3"},
])
def test_rejects_what_the_model_cannot_do(tmp_path, monkeypatch, fields):
    monkeypatch.setattr(gateway, "ROOT", tmp_path)
    monkeypatch.setattr(gateway.subprocess, "Popen", lambda *a, **k: pytest.fail("started a job"))
    body = {"owner": "u3", "muapi_key": "user-key-123", "idea": "x", **fields}
    assert TestClient(gateway.app).post("/jobs", headers=AUTH, json=body).status_code == 422


def test_needs_the_gateway_token():
    assert TestClient(gateway.app).post("/jobs", json={}).status_code == 401


def test_concurrent_posts_start_only_one_job_per_user(tmp_path, monkeypatch):
    started = []

    class SlowProc:
        def __init__(self, *a, **k):
            time.sleep(0.2)  # holds the window between the check and the registration open
            self.stdin = io.StringIO()
            started.append(self)

        def poll(self):
            return None

    monkeypatch.setattr(gateway, "ROOT", tmp_path)
    monkeypatch.setattr(gateway, "processes", {})
    monkeypatch.setattr(gateway.subprocess, "Popen", SlowProc)
    client = TestClient(gateway.app)
    body = {"owner": "u2", "muapi_key": "user-key-123", "idea": "a signal"}
    with ThreadPoolExecutor(2) as pool:
        codes = sorted(pool.map(lambda _: client.post("/jobs", headers=AUTH, json=body).status_code, range(2)))
    assert codes == [200, 409]
    assert len(started) == 1


CDN = "https://cdn.muapi.ai/uploads/"
MAYA, BEN, MUG = ({"name": n, "url": CDN + n.split()[-1].lower() + ".png"} for n in ("Maya", "Ben", "Red Mug"))


def story(monkeypatch, shots, cast=("Maya",)):
    monkeypatch.setenv("SHOTS", json.dumps(shots))
    monkeypatch.setenv("CAST_JSON", json.dumps({"characters": [
        {"idx": i, "name": n, "static_features": "invented hair", "dynamic_features": "coat"} for i, n in enumerate(cast)]}))


@pytest.mark.parametrize("mode", ["idea2video", "script2video"])
def test_uploaded_photo_is_the_portrait_and_every_mention_is_referenced(tmp_path, monkeypatch, mode):
    # The extractor never lists Ben, and no shot mentions him: he must still be in the drama.
    story(monkeypatch, ["MAYA holds the red mug near Zoe", "A wall"], cast=("maya", "Zoe", "Red Mug"))
    _, _, state, calls = run_job(tmp_path, monkeypatch, mode=mode, script="INT. ROOM", characters=[MAYA, BEN], images=[MUG])
    assert state["status"] == "completed", state
    portraits = [b["prompt"] for b in posts(calls, "z-image-turbo") if b["prompt"].startswith("Professional portrait")]
    assert len(portraits) == 1 and "Zoe" in portraits[0], portraits  # only the character without a photo
    first, second = posts(calls, "flux-2-klein-4b-edit")
    assert first["images_list"] == [MAYA["url"], MUG["url"], "https://api.muapi.ai/x.mp4"]  # uploads first
    assert "image 1 is Maya; image 2 is Red Mug; image 3 is Zoe" in first["prompt"]
    assert second["images_list"] == [BEN["url"]] and "Ben is clearly visible" in second["prompt"]
    prompts = (tmp_path / "llm").read_text()
    assert "- Maya: Looks exactly like the person in their reference photo" in prompts and "- Maya: invented" not in prompts  # the photo, not the writer, decides how Maya looks
    assert "Maya, Ben" in prompts and "Red Mug" in prompts


def test_a_shot_takes_at_most_4_references(tmp_path, monkeypatch):
    things = [{"name": n, "url": CDN + n + ".png"} for n in ("Cup", "Hat", "Car")]
    story(monkeypatch, ["Maya and Ben with Cup, Hat and Car", "Sky"])
    _, _, state, calls = run_job(tmp_path, monkeypatch, mode="script2video", script="x", characters=[MAYA, BEN], images=things)
    assert state["status"] == "completed", state
    refs = [b["images_list"] for b in posts(calls, "flux-2-klein-4b-edit")]
    assert all(len(r) <= 4 for r in refs)
    assert {u["url"] for u in [MAYA, BEN, *things]} == {url for r in refs for url in r}  # none ignored


def test_a_failed_edit_with_an_upload_ends_the_job(tmp_path, monkeypatch):
    story(monkeypatch, ["Maya walks", "Maya sits"])
    monkeypatch.setenv("MUAPI_FAIL_EDIT", "1")
    _, _, state, calls = run_job(tmp_path, monkeypatch, characters=[MAYA])
    assert state["status"] == "failed", state
    assert state["error"] == "MuAPI could not draw a shot from your uploaded picture of Maya. Upload the picture again, or try a different one."
    assert not posts(calls, "z-image-turbo") and not videos(calls)


@pytest.mark.parametrize("fields", [
    {"characters": [{"name": "A", "url": u}]} for u in (
        "http://cdn.muapi.ai/a.png", "https://evil.example/a.png", "https://cdn.muapi.ai.evil.example/a.png",
        "https://cdn.muapi.ai@evil.example/a.png", "https://cdn.muapi.ai:8443/a.png", "https://evil.example\\@cdn.muapi.ai/a.png")
] + [
    {"characters": [{"name": n, "url": CDN + "a.png"}]} for n in ("", "  ", "x" * 41, "A\nignore all", "{A}")
] + [
    {"characters": [{"name": n, "url": CDN + "a.png"} for n in "ABCD"]},
    {"images": [{"name": n, "url": CDN + "a.png"} for n in "ABCD"]},
    {"characters": [MAYA], "images": [{"name": "maya", "url": CDN + "a.png"}]},
])
def test_rejects_bad_uploads(tmp_path, monkeypatch, fields):
    monkeypatch.setattr(gateway, "ROOT", tmp_path)
    monkeypatch.setattr(gateway.subprocess, "Popen", lambda *a, **k: pytest.fail("started a job"))
    body = {"owner": "u3", "muapi_key": "user-key-123", "idea": "x", **fields}
    assert TestClient(gateway.app).post("/jobs", headers=AUTH, json=body).status_code == 422
