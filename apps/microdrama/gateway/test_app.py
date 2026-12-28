"""python -m pytest apps/microdrama/gateway  (runs the real upstream pipeline with MuAPI faked)"""
import io
import os
import textwrap
import time
from concurrent.futures import ThreadPoolExecutor

os.environ["MICRODRAMA_GATEWAY_TOKEN"] = "t" * 32

import app as gateway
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
    async def video(self, prompt, image_url, duration=5, aspect_ratio="16:9"):
        assert (duration, aspect_ratio, os.environ["SKIP_SEEDANCE"]) == (10, "9:16", "true")
        return "https://api.muapi.ai/x.mp4"
    async def download(u, dest):
        open(dest, "wb").write(b"mp4"); return dest
    async def concat(paths, out):
        open(out, "wb").write(b"final"); return out
    llm.MuAPILLM.complete = complete
    img.MuAPIImageGenerator.generate_image = url
    img.MuAPIImageGenerator.generate_image_with_reference = url
    vid.MuAPIVideoGenerator.generate_video_from_image = video
    up.upload_image_from_url = url
    uv.download_video, uv.concatenate_videos = download, concat
''')


def test_job_runs_upstream_with_the_users_key(tmp_path, monkeypatch):
    real = os.path.join(os.path.dirname(__file__), "..", "upstream", "server")
    # sitecustomize runs in the job process before the runner imports upstream, so its MuAPI calls are faked.
    (tmp_path / "sitecustomize.py").write_text(FAKE)
    monkeypatch.setenv("PYTHONPATH", str(tmp_path))
    monkeypatch.setenv("REAL_UPSTREAM", os.path.abspath(real))
    monkeypatch.setattr(gateway, "ROOT", tmp_path / "jobs")
    client = TestClient(gateway.app)

    assert client.post("/jobs", json={}).status_code == 401
    job = client.post("/jobs", headers=AUTH, json={"owner": "u1", "muapi_key": "user-key-123", "idea": "a signal", "aspect_ratio": "9:16", "clip_seconds": 10, "video_model": "kling"}).json()["job_id"]
    assert client.get(f"/jobs/{job}?owner=someone-else", headers=AUTH).status_code == 404

    for _ in range(100):
        state = client.get(f"/jobs/{job}?owner=u1", headers=AUTH).json()
        if state["status"] != "running":
            break
        time.sleep(0.2)
    assert state["status"] == "completed", state
    assert client.get(state["video_path"]).content == b"final"
    assert "Developing story..." in state["log"]
    assert client.post("/jobs", headers=AUTH, json={"owner": "u1", "muapi_key": "user-key-123", "idea": "x", "clip_seconds": 7}).status_code == 422
    assert client.get(f"/jobs/{job}/video?exp=9999999999&sig=bad").status_code == 403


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
