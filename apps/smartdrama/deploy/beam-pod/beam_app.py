"""SmartDrama as the Beam Pod `smartvideo-microdrama`. Deploying this REPLACES the server behind that name.
Read README.md first. From the repository root:

    beam deploy apps/smartdrama/deploy/beam-pod/beam_app.py:pod
"""
import os

from beam import DurableDisk, Image, Pod, Volume, env

HERE = "apps/smartdrama/deploy/beam-pod"

# Not secrets. Read on the deploying computer and stored with the deployment.
# The studio runs inside both SmartVideo apps and calls this Pod from their pages, so their origins must be allowed on
# the WebSockets (plain HTTP already allows any origin and authorizes by token).
SHELLS = "https://go.smartvid.app,https://smartvid.app"
settings = {
    # Uploaded files get absolute links on this address, and keep-warm requests it while jobs run.
    "AID_PUBLIC_URL": "https://smartvideo-microdrama-d41928b-latest-8000.app.beam.cloud",
    "CANVAS_WEBSOCKET_ALLOWED_ORIGINS": SHELLS,  # also the notification socket
    "AID_PREVIZ_WEBSOCKET_ALLOWED_ORIGINS": SHELLS,
}
settings.update({k: os.environ[k] for k in
                 ("AID_PUBLIC_URL", "AID_KEEPWARM_URL", "AID_ADMIN_HOST", "AID_KEEPWARM_MAX_HOURS",
                  "AID_CLERK_SESSION_MAX_MINUTES", "JAVA_OPTS") if os.environ.get(k)})

pod = Pod(
    name="smartvideo-microdrama",
    image=Image.from_dockerfile(
        f"{HERE}/Dockerfile", context_dir="apps/smartdrama",
        build_args={"NEXT_PUBLIC_SMARTVID_HOSTS": os.environ.get("NEXT_PUBLIC_SMARTVID_HOSTS", "")}),
    entrypoint=["python3", "-u", "/opt/aid/supervisor.py"],
    ports=[8000],
    cpu=2,
    memory="6Gi",
    secrets=["SMARTDRAMA_TOKEN_SECRET", "SMARTDRAMA_KEY_ENCRYPTION_SECRET", "SMARTDRAMA_ADMIN_PASSWORD",
             "AID_CLERK_INSTANCES"],
    env=settings,
    # MySQL, Redis and uploads: local disk, one container at a time.
    disks=[DurableDisk(name="smartvideo-smartdrama-data", size="50Gi", mount_path="/data")],
    # SQL dumps only. The old studio's volume (smartvideo-microdrama-data) is not mounted or changed.
    volumes=[Volume(name="smartvideo-smartdrama-backups", mount_path="/backups")],
    keep_warm_seconds=600,  # then scale to zero
    authorized=False,  # the app signs users in with Clerk
)
