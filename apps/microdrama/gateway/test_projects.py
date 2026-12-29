"""Step-by-step projects, with MuAPI faked at the HTTP layer so upstream's own code runs."""
import json
import os
import subprocess
import textwrap
import time

os.environ["MICRODRAMA_GATEWAY_TOKEN"] = "t" * 32

import app as gateway
import httpx
import projects
import pytest
from fastapi.testclient import TestClient

AUTH = {"Authorization": "Bearer " + "t" * 32}
KEY = "user-key-123"
FAKE = textwrap.dedent('''
    import asyncio, json, os, uuid, httpx
    FIX = os.environ["FIXTURES"]

    def llm(prompt):
        if "Develop a story" in prompt: return "A story."
        if "write individual scene scripts" in prompt:
            return json.dumps({"scenes": [{"title": "One", "script": "MAYA: Hello."}]})
        if "Extract all characters" in prompt:
            return json.dumps({"characters": [{"idx": 0, "name": "Maya", "static_features": "tall", "dynamic_features": "coat"}]})
        if "distinct location" in prompt:
            return json.dumps({"scenes": [{"name": "Base", "description": "icy"}], "props": [], "voices": {"Maya": "English_CalmWoman"}})
        if "Design a storyboard" in prompt:
            shot = {"idx": 0, "visual_desc": "Maya at the base", "motion_desc": "pan", "audio_desc": "wind"}
            return json.dumps({"shots": [shot, dict(shot, idx=1)]})
        if "who speaks" in prompt:
            line = lambda text: {"speaker": "Maya", "dialogue": text, "assets": ["Maya", "Base"]}
            return json.dumps({"shots": [line("Hello there."), line("Goodbye.")]})
        return json.dumps({"script": "Rewritten."})

    def handler(request):
        url = str(request.url)
        mode = os.environ.get("FAKE_MODE", "")
        if "cdn.test" in url:
            if mode == "no-download":
                return httpx.Response(500)
            return httpx.Response(200, content=open(os.path.join(FIX, url.rsplit(".", 1)[1]), "rb").read())
        if url.endswith("/upload_file"):
            return httpx.Response(200, json={"url": "https://cdn.test/up.png"})
        if url.endswith("/result"):
            rid = url.split("/")[-2]
            job_model, out = json.load(open(os.path.join(FIX, "job-" + rid)))
            if mode == "poll-error" and job_model != "claude-sonnet-4-6":
                return httpx.Response(500)
            if mode == "seedance-fails" and "seedance" in job_model:
                return httpx.Response(200, json={"status": "failed", "error": "nope"})
            return httpx.Response(200, json={"status": "completed", "outputs": [out]})
        model, body = url.rsplit("/", 1)[1], json.loads(request.content)
        with open(os.path.join(FIX, "calls.jsonl"), "a") as log:
            log.write(json.dumps([model, body]) + "\\n")
        if mode == "submit-timeout" and model != "claude-sonnet-4-6":
            raise httpx.ReadTimeout("timed out", request=request)
        if mode == "submit-502" and model != "claude-sonnet-4-6":
            return httpx.Response(502)
        if mode == "unauthorized" and model != "claude-sonnet-4-6":
            return httpx.Response(401)
        if mode == "no-video" and ("seedance" in model or "kling" in model):
            return httpx.Response(500, text="boom")
        if model == "claude-sonnet-4-6":
            out = "https://cdn.test/sandbox.png" if mode == "sandbox-llm" else llm(body["prompt"])
        else:
            ext = "wav" if "speech" in model else "mp4" if ("video" in model or "kling" in model) else "png"
            out = "https://cdn.test/a." + ext
        rid = uuid.uuid4().hex
        json.dump([model, out], open(os.path.join(FIX, "job-" + rid), "w"))
        return httpx.Response(200, json={"request_id": rid})

    real = httpx.AsyncClient.__init__
    def init(self, *a, **k):
        k["transport"] = httpx.MockTransport(handler)
        real(self, *a, **k)
    httpx.AsyncClient.__init__ = init
    sleep = asyncio.sleep
    asyncio.sleep = lambda *a, **k: sleep(0)
''')


@pytest.fixture(scope="session")
def fixtures(tmp_path_factory):
    d = tmp_path_factory.mktemp("fx")
    ffmpeg = ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i"]
    subprocess.run([*ffmpeg, "color=c=blue:s=64x64:r=10:d=1", "-pix_fmt", "yuv420p", str(d / "v.mp4")], check=True)
    os.replace(d / "v.mp4", d / "mp4")
    subprocess.run([*ffmpeg, "sine=d=2", str(d / "a.wav")], check=True)  # the voice is longer than the clip
    os.replace(d / "a.wav", d / "wav")
    (d / "png").write_bytes(b"png")
    (d / "sitecustomize.py").write_text(FAKE)
    return d


@pytest.fixture
def client(tmp_path, monkeypatch, fixtures):
    monkeypatch.setenv("PYTHONPATH", str(fixtures))
    monkeypatch.setenv("FIXTURES", str(fixtures))
    monkeypatch.setattr(gateway, "ROOT", tmp_path)
    monkeypatch.setattr(projects, "processes", {})
    (fixtures / "calls.jsonl").write_text("")
    return TestClient(gateway.app)


def make(client, owner="u1", **settings):
    return client.post("/projects", headers=AUTH, json={"owner": owner, "settings": {"idea": "a signal", **settings}}).json()["id"]


def get(client, pid, owner="u1"):
    return client.get(f"/projects/{pid}?owner={owner}", headers=AUTH).json()


def start(client, pid, action, **more):
    return client.post(f"/projects/{pid}/actions", headers=AUTH, json={"owner": "u1", "muapi_key": KEY, "action": action, **more})


def run(client, pid, action, **more):
    response = start(client, pid, action, **more)
    assert response.status_code == 202, response.text
    for _ in range(600):
        project = get(client, pid)
        if not project["task"]["running"]:
            return project
        time.sleep(0.1)
    raise AssertionError("action did not finish")


def patch(client, pid, **body):
    return client.patch(f"/projects/{pid}", headers=AUTH, json={"owner": "u1", **body})


def boarded(client):
    pid = make(client)
    for action in ("script", "assets", "images", "storyboard"):
        project = run(client, pid, action)
        assert not project["task"]["error"], project["task"]
    return pid


def test_full_flow_export_srt_signed_media_and_edits(client, tmp_path):
    pid = boarded(client)
    for action in ("frames", "videos", "voices"):
        project = run(client, pid, action)
        assert not project["task"]["error"], project["task"]
    assert [a["voice_id"] for a in project["assets"] if a["kind"] == "character"] == ["English_CalmWoman"]
    calls = open(os.path.join(os.environ["FIXTURES"], "calls.jsonl")).read()
    assert '"images_list": ["https://cdn.test/up.png", "https://cdn.test/up.png"]' in calls  # both assets referenced

    project = run(client, pid, "export")
    assert not project["task"]["error"], project["task"]
    srt = client.get(project["export"]["srt_url"]).text
    # Each 1s clip is held for its 2s voice, so the second cue starts at 2s.
    assert "00:00:00,000 --> 00:00:02" in srt and "\n00:00:02," in srt and "Goodbye." in srt
    video = project["export"]["video_url"]
    assert client.get(video).status_code == 200
    assert client.get(video.split("&sig=")[0] + "&sig=bad").status_code == 403
    assert client.get(video.replace("exp=", "exp=1")).status_code == 403

    for path in tmp_path.rglob("*"):
        if path.is_file():
            assert KEY.encode() not in path.read_bytes(), path

    project = run(client, pid, "lipsync")
    assert all(s["lipsync_url"] and s["status"] == "ready" for s in project["shots"])
    assert project["export"]["video_url"] is None

    first, second = project["shots"]
    project = patch(client, pid, shots=[{**first, "dialogue": "New line", "video_url": "https://evil"}, {**second, "motion": "zoom"}]).json()
    a, b = project["shots"]
    assert a["video_url"].startswith("/media/") and a["voice_url"] is None and a["lipsync_url"] is None
    assert b["video_url"] is None and b["voice_url"] and b["frame_url"]
    project = patch(client, pid, shots=[{**a, "visual": "Different"}, b]).json()
    assert project["shots"][0]["frame_url"] is None and project["shots"][0]["video_url"] is None
    assets = [{**x, "outfit": "red"} if x["name"] == "Maya" else x for x in project["assets"]]
    project = patch(client, pid, assets=assets).json()
    assert [bool(x["image_url"]) for x in project["assets"]] == [False, True]


def test_ownership_busy_and_estimate(client, monkeypatch):
    pid = make(client)
    assert client.get(f"/projects/{pid}?owner=u2", headers=AUTH).status_code == 404
    assert client.patch(f"/projects/{pid}", headers=AUTH, json={"owner": "u2", "story": "x"}).status_code == 404
    for op in ("actions", "estimate"):
        assert client.post(f"/projects/{pid}/{op}", headers=AUTH, json={"owner": "u2", "muapi_key": KEY, "action": "script"}).status_code == 404
    assert client.get("/projects?owner=u2", headers=AUTH).json() == {"projects": []}
    assert client.get(f"/projects/{pid}?owner=u1").status_code == 401

    answers = iter([httpx.Response(200, json={"cost": 0.5}), httpx.Response(404)])
    real_client = httpx.Client
    fake = httpx.MockTransport(lambda r: next(answers))
    body = {"owner": "u1", "muapi_key": KEY, "action": "script"}

    class Priced(real_client):
        def __init__(self, **k):
            super().__init__(transport=fake, **k)
    monkeypatch.setattr(projects, "httpx", type("H", (), {"Client": Priced, "HTTPError": httpx.HTTPError}))
    assert client.post(f"/projects/{pid}/estimate", headers=AUTH, json=body).json() == {"total": 1.0, "items": 1, "unpriced": 0}  # two LLM calls
    assert client.post(f"/projects/{pid}/estimate", headers=AUTH, json=body).json() == {"total": None, "items": 1, "unpriced": 1}

    class Busy:
        def poll(self):
            return None
    projects.processes[pid] = Busy()
    saved = projects.store.load(projects.root() / pid)
    saved["task"]["running"] = True
    projects.store.save(projects.root() / pid, saved)
    assert start(client, make(client), "script").status_code == 409
    assert patch(client, pid, story="x").status_code == 409


def test_failures_are_reported_and_export_refuses(client, monkeypatch):
    monkeypatch.setenv("FAKE_MODE", "sandbox-llm")
    pid = make(client)
    project = run(client, pid, "script")
    assert project["task"]["error"] and project["scenes"] == [] and project["story"] == ""  # no sample story

    monkeypatch.setenv("FAKE_MODE", "")
    pid = boarded(client)
    monkeypatch.setenv("FAKE_MODE", "unauthorized")  # upstream returns a placeholder image for this
    project = run(client, pid, "frames")
    assert all(s["status"] == "failed" and s["error"] and not s["frame_url"] for s in project["shots"])
    assert project["task"]["error"].startswith("2 of 2 failed")

    monkeypatch.setenv("FAKE_MODE", "")
    run(client, pid, "frames")
    monkeypatch.setenv("FAKE_MODE", "no-video")
    project = run(client, pid, "videos")
    assert [s["status"] for s in project["shots"]] == ["failed", "failed"] and KEY not in str(project)
    assert start(client, pid, "export").status_code == 422
    assert start(client, pid, "export", skip_missing=True).status_code == 422  # nothing at all to join

    monkeypatch.setenv("FAKE_MODE", "")
    run(client, pid, "videos", ids=[project["shots"][0]["id"]])
    response = start(client, pid, "export")
    assert response.status_code == 422 and "Scene 1, shot 2" in response.json()["detail"]
    done = run(client, pid, "export", skip_missing=True)
    assert [x["label"] for x in done["export"]["skipped"]] == ["Scene 1, shot 2"] and done["export"]["video_url"]


def test_estimate_runs_in_parallel_and_stops_at_the_deadline(client, monkeypatch):
    pid = make(client)
    shots = [{"visual": f"shot {i}"} for i in range(300)]
    assert patch(client, pid, scenes=[{"id": "s1"}], shots=shots).status_code == 200

    def slow(request):
        time.sleep(0.2)  # one after another this would take a minute
        return httpx.Response(200, json={"cost": 0.01})

    class Slow(httpx.Client):
        def __init__(self, **k):
            super().__init__(transport=httpx.MockTransport(slow), **k)
    monkeypatch.setattr(projects, "httpx", type("H", (), {"Client": Slow, "HTTPError": httpx.HTTPError}))
    monkeypatch.setattr(projects, "ESTIMATE_SECONDS", 1)
    began = time.monotonic()
    answer = client.post(f"/projects/{pid}/estimate", headers=AUTH, json={"owner": "u1", "muapi_key": KEY, "action": "frames"}).json()
    assert time.monotonic() - began < 5
    assert 0 < answer["unpriced"] < 300 and answer["total"] > 0


def test_renamed_character_keeps_lines_and_voice(client):
    pid = make(client)
    cast = [{"id": "a1", "kind": "character", "name": "Maya", "voice_id": "English_CalmWoman"}]
    patch(client, pid, scenes=[{"id": "s1"}], assets=cast, shots=[{"speaker": "Maya", "dialogue": "Hi"}])
    project = patch(client, pid, assets=[{**cast[0], "name": "Mia"}]).json()
    assert project["shots"][0]["speaker"] == "Mia"


def test_running_step_keeps_the_container_warm(monkeypatch):
    pinged = []
    monkeypatch.setattr(projects, "WARM_SECONDS", 0)
    monkeypatch.setattr(projects.httpx, "get", lambda url, **k: pinged.append(url))
    polls = iter([None, None, 0])
    proc = type("P", (), {"poll": lambda self: next(polls)})()
    projects.stay_warm(proc, type("R", (), {"headers": {"host": "gw.example"}})())
    for _ in range(100):
        if len(pinged) == 2:
            break
        time.sleep(0.01)
    assert pinged == ["https://gw.example/health"] * 2


def submitted(fixtures):
    """Models of the paid media submissions since the last call."""
    calls = fixtures / "calls.jsonl"
    models = [json.loads(line)[0] for line in calls.read_text().splitlines()]
    calls.write_text("")
    return sorted("seedance" if "seedance" in m else "kling" if "kling" in m else m for m in models)


@pytest.mark.parametrize("mode", ["poll-error", "no-download"])
def test_an_accepted_job_is_collected_not_paid_again(client, monkeypatch, fixtures, mode):
    pid = boarded(client)
    for action in ("frames", "videos", "voices"):
        submitted(fixtures)
        monkeypatch.setenv("FAKE_MODE", mode)
        project = run(client, pid, action)
        assert all(s["status"] == "failed" and "already paid" in s["error"] for s in project["shots"]), project["task"]
        assert len(submitted(fixtures)) == 2  # one each, no Kling fallback
        assert "pending" not in json.dumps(project) and "cdn.test" not in json.dumps(project)
        monkeypatch.setenv("FAKE_MODE", "")
        project = run(client, pid, action)
        assert not project["task"]["error"], project["task"]
        assert submitted(fixtures) == []


def test_kling_fallback_only_for_rejected_or_failed_jobs(client, monkeypatch, fixtures):
    pid = boarded(client)
    run(client, pid, "frames")
    submitted(fixtures)
    monkeypatch.setenv("FAKE_MODE", "seedance-fails")
    project = run(client, pid, "videos")
    assert not project["task"]["error"], project["task"]
    assert submitted(fixtures) == ["kling", "kling", "seedance", "seedance"]


def test_edits_drop_the_paid_job_they_invalidate(client, monkeypatch, fixtures, tmp_path):
    monkeypatch.setenv("FAKE_MODE", "no-download")
    pid = boarded_without_images(client)
    project = run(client, pid, "images")
    assert all(a["status"] == "failed" for a in project["assets"])
    assets = [{**project["assets"][0], "description": "short"}, *project["assets"][1:]]
    assert patch(client, pid, assets=assets).status_code == 200
    monkeypatch.setenv("FAKE_MODE", "")
    submitted(fixtures)
    project = run(client, pid, "images")
    assert not project["task"]["error"] and len(submitted(fixtures)) == 1  # only the edited one is paid again


def boarded_without_images(client):
    pid = make(client)
    for action in ("script", "assets"):
        run(client, pid, action)
    return pid


@pytest.mark.parametrize("mode", ["submit-timeout", "submit-502"])
def test_an_uncertain_submission_is_not_sent_again(client, monkeypatch, fixtures, mode):
    pid = boarded(client)
    submitted(fixtures)
    monkeypatch.setenv("FAKE_MODE", mode)
    project = run(client, pid, "frames")
    assert all(s["status"] == "failed" and "already have accepted" in s["error"] for s in project["shots"])
    assert len(submitted(fixtures)) == 2
    monkeypatch.setenv("FAKE_MODE", "")
    project = run(client, pid, "frames")
    assert project["task"]["error"] and submitted(fixtures) == []
    # Changing the inputs is the way out: it asks for a different job.
    shots = [{**project["shots"][0], "visual": "Different"}, project["shots"][1]]
    assert patch(client, pid, shots=shots).status_code == 200
    run(client, pid, "frames")
    assert len(submitted(fixtures)) == 1
