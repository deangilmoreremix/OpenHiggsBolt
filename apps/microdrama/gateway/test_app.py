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
        return fallback or "story"
    async def url(*a, **k): return "https://api.muapi.ai/x.png"
    import httpx, json
    # The video call is NOT faked at class level: the gateway's override runs and only the network is.
    def answer(request):
        with open(os.environ["CALLS"], "a") as log:
            body = json.loads(request.content) if request.content else None
            log.write(json.dumps([request.method, str(request.url), request.headers.get("x-api-key"), body]) + "\\n")
        status = int(os.environ.get("MUAPI_STATUS", "200"))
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
    img.MuAPIImageGenerator.generate_image = url
    img.MuAPIImageGenerator.generate_image_with_reference = url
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


def test_job_runs_upstream_with_the_users_key_and_chosen_model(tmp_path, monkeypatch):
    client, job, state, calls = run_job(tmp_path, monkeypatch, aspect_ratio="9:16", clip_seconds=10, video_model="kling-v2.1-master-i2v")
    assert state["status"] == "completed", state
    assert client.get(f"/jobs/{job}?owner=someone-else", headers=AUTH).status_code == 404
    assert client.get(state["video_path"]).content == b"final"
    assert "Developing story..." in state["log"]
    assert client.get(f"/jobs/{job}/video?exp=9999999999&sig=bad").status_code == 403
    method, url, key, body = calls[0]
    assert (method, url, key) == ("POST", "https://api.muapi.ai/api/v1/kling-v2.1-master-i2v", "user-key-123")
    assert body["image_url"].startswith("https://") and body["prompt"]
    assert (body["duration"], body["aspect_ratio"]) == (10, "9:16")


@pytest.mark.parametrize("sent,endpoint", [(None, "seedance-2-vip-image-to-video"), ("seedance", "seedance-2-vip-image-to-video"), ("kling", "kling-v2.1-master-i2v")])
def test_default_and_old_model_names(tmp_path, monkeypatch, sent, endpoint):
    _, _, state, calls = run_job(tmp_path, monkeypatch, **({"video_model": sent} if sent else {}))
    assert state["status"] == "completed", state
    assert calls[0][1].endswith("/" + endpoint)
    if endpoint.startswith("seedance"):
        assert isinstance(calls[0][3]["images_list"], list) and calls[0][3]["duration"] == 5


@pytest.mark.parametrize("status", [401, 403, 500])
def test_a_refused_or_failed_model_fails_the_job_without_another_model(tmp_path, monkeypatch, status):
    monkeypatch.setenv("MUAPI_STATUS", str(status))
    _, _, state, calls = run_job(tmp_path, monkeypatch, video_model="seedance-2-vip-image-to-video")
    assert state["status"] == "failed", state
    assert "video_path" not in state
    assert {url for _, url, _, _ in calls} == {"https://api.muapi.ai/api/v1/seedance-2-vip-image-to-video"}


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
