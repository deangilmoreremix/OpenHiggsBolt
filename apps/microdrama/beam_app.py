"""Beam deployment for AI Micro Drama (CPU only, scales to zero).

    beam secret create MICRODRAMA_GATEWAY_TOKEN <value>    (same value in Netlify, 16+ characters)
    beam deploy apps/microdrama/beam_app.py:pod --name smartvideo-microdrama    (from the repo root)

One container. Projects, jobs and finished files are on a Beam volume mounted at MICRODRAMA_DATA_DIR, so
they outlive the container. A running job or step would stop if the container spun down, so while one runs
the gateway calls its own /health (projects.stay_warm); set MICRODRAMA_PUBLIC_URL if the Host header it
sees is not its public address.
"""
from beam import Image, Pod, Volume

pod = Pod(
    name="smartvideo-microdrama",
    image=Image.from_dockerfile("apps/microdrama/Dockerfile", context_dir="apps/microdrama"),
    ports=[8000],
    entrypoint=["python", "-m", "uvicorn", "app:app", "--app-dir", "/app/gateway", "--host", "0.0.0.0", "--port", "8000"],
    cpu=1,
    memory="2Gi",
    secrets=["MICRODRAMA_GATEWAY_TOKEN"],
    env={"MICRODRAMA_DATA_DIR": "/data"},
    volumes=[Volume(name="smartvideo-microdrama-data", mount_path="/data")],
    keep_warm_seconds=120,
    authorized=False,  # app.py checks the bearer token itself
)
