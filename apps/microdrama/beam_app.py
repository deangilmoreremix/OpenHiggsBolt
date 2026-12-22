"""Beam deployment for MicroDrama Studio (CPU only, scales to zero).

    beam secret create MICRODRAMA_GATEWAY_TOKEN <value>    (same value in Netlify, 16+ characters)
    beam deploy apps/microdrama/beam_app.py:pod --name smartvideo-microdrama    (from the repo root)

One container: job state and finished videos live on its disk. Status polls keep it warm while a user
watches. If everyone leaves for keep_warm_seconds, running jobs and finished videos are lost.
"""
from beam import Image, Pod

pod = Pod(
    name="smartvideo-microdrama",
    image=Image.from_dockerfile("apps/microdrama/Dockerfile", context_dir="apps/microdrama"),
    ports=[8000],
    entrypoint=["python", "-m", "uvicorn", "app:app", "--app-dir", "/app/gateway", "--host", "0.0.0.0", "--port", "8000"],
    cpu=2,
    memory="4Gi",
    secrets=["MICRODRAMA_GATEWAY_TOKEN"],
    keep_warm_seconds=900,
    authorized=False,  # app.py checks the bearer token itself
)
