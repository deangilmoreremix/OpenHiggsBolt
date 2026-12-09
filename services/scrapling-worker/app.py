"""
Scrapling-powered Beam Cloud discovery worker.

HTTP entry point for on-demand website discovery. Scales to zero when idle.
CPU-only. No GPU.

Endpoints:
  POST /discover          - Start a discovery job
  GET  /discover/status   - Poll job status
  POST /discover/cancel   - Cancel a running job
  GET  /health            - Health check
"""

from __future__ import annotations

import asyncio
import time
import uuid
from typing import Optional

import hmac
import os

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

from schemas import (
    DiscoverAssetsRequest,
    DiscoveryResponse,
    JobStatusResponse,
    DiscoveredAsset,
    BusinessProfile,
    BrandProfile,
)
from crawler import ScraplingCrawler, CrawlConfig, CrawlResult
from security import SSRFError, validate_url

# Every request must carry the shared secret the app's server sends as `x-internal-service-token`. The worker FAILS CLOSED: with no secret configured
# it refuses to serve anything except /health, unless it is explicitly started for local development (ALLOW_UNAUTHENTICATED_DEV=1).
SECRET_ENV_NAMES = ("BEAM_DISCOVERY_SECRET", "INTERNAL_FUNCTION_SECRET")


def _secret() -> str:
    for name in SECRET_ENV_NAMES:
        if os.environ.get(name):
            return os.environ[name]
    return ""


async def require_service_token(x_internal_service_token: Optional[str] = Header(default=None)) -> None:
    secret = _secret()
    if not secret:
        if os.environ.get("ALLOW_UNAUTHENTICATED_DEV") == "1":
            return
        raise HTTPException(status_code=503, detail="Worker is not configured with a service secret")
    if not x_internal_service_token or not hmac.compare_digest(x_internal_service_token.encode(), secret.encode()):
        raise HTTPException(status_code=401, detail="Unauthorized")


app = FastAPI(title="SmartVideo Personalization Discovery", version="1.0.0")

# In-memory job store (persisted via checkpoints on disk). In production this
# would be backed by Redis/Supabase; checkpoints survive worker restarts.
JOBS: dict[str, dict] = {}
CRAWLERS: dict[str, ScraplingCrawler] = {}

CHECKPOINT_DIR = "/tmp/scrapling_checkpoints"
TERMINAL = {"complete", "error", "cancelled"}


def _new_job_id() -> str:
    return f"job_{uuid.uuid4().hex[:16]}"


@app.get("/health")
async def health():
    return {"status": "ok", "worker": "scrapling_beam", "cpu_only": True}


@app.post("/discover", dependencies=[Depends(require_service_token)])
async def discover(req: DiscoverAssetsRequest):
    # Validate URL (SSRF gate).
    try:
        validate_url(str(req.website_url))
    except SSRFError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    job_id = req.job_id or _new_job_id()

    # Idempotency: same job id returns existing job.
    if job_id in JOBS:
        existing = JOBS[job_id]
        return JobStatusResponse(
            job_id=job_id,
            status=existing["status"],
            result=existing.get("result"),
            error=existing.get("error"),
        )

    config = CrawlConfig(
        max_pages=req.max_pages,
        max_assets=req.max_assets,
        depth=req.depth,
        categories=req.categories,
        cache_reuse=req.cache_reuse,
        checkpoint_dir=CHECKPOINT_DIR,
        job_id=job_id,
    )
    crawler = ScraplingCrawler(config)
    CRAWLERS[job_id] = crawler

    JOBS[job_id] = {
        "status": "pending",
        "progress": 0.0,
        "pages_discovered": 0,
        "pages_completed": 0,
        "result": None,
        "error": None,
        "created_at": time.time(),
    }

    # Run crawl in background.
    asyncio.create_task(_run_crawl(job_id, str(req.website_url)))

    return JobStatusResponse(
        job_id=job_id,
        status="pending",
        progress=0.0,
        pages_discovered=0,
        pages_completed=0,
    )


@app.get("/discover/status", response_model=JobStatusResponse, dependencies=[Depends(require_service_token)])
async def discover_status(job_id: str):
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return JobStatusResponse(
        job_id=job_id,
        status=job["status"],
        progress=job.get("progress", 0.0),
        pages_discovered=job.get("pages_discovered", 0),
        pages_completed=job.get("pages_completed", 0),
        partial_results=job.get("partial_results", False),
        checkpoint_available=job.get("checkpoint_available", False),
        result=job.get("result"),
        error=job.get("error"),
    )


@app.post("/discover/cancel", dependencies=[Depends(require_service_token)])
async def discover_cancel(request: Request, job_id: Optional[str] = None):
    """Cancel a job. The id may come as a query parameter or in a JSON body ({"job_id": ...}), which is what the app's server client sends."""
    if not job_id:
        try:
            body = await request.json()
            job_id = body.get("job_id") if isinstance(body, dict) else None
        except Exception:
            job_id = None
    if not job_id:
        raise HTTPException(status_code=422, detail="job_id is required")
    job = JOBS.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    # Cancelling a finished job is a no-op: a terminal state is never overwritten.
    if job["status"] in TERMINAL:
        return {"ok": True, "job_id": job_id, "status": job["status"], "changed": False}
    crawler = CRAWLERS.get(job_id)
    if crawler is not None:
        crawler.cancel()
    job["status"] = "cancelled"
    return {"ok": True, "job_id": job_id, "status": "cancelled", "changed": True}


async def _run_crawl(job_id: str, website_url: str) -> None:
    crawler = CRAWLERS.get(job_id)
    job = JOBS.get(job_id)
    if crawler is None or job is None:
        return

    job["status"] = "running"
    job["progress"] = 0.0
    start = time.monotonic()

    try:
        result = await crawler.crawl(website_url, job_id=job_id)

        elapsed_ms = int((time.monotonic() - start) * 1000)
        response = DiscoveryResponse(
            job_id=job_id,
            status="complete" if not result.error else "error",
            depth=crawler.config.depth,
            pages_crawled=result.pages_crawled,
            raw_candidates=result.raw_candidates,
            discovered_assets=result.assets,
            business_profile=result.business_profile,
            duration_ms=result.duration_ms or elapsed_ms,
            cache_hit=result.cache_hit,
            error=result.error,
        )

        if job["status"] == "cancelled":
            return  # cancelled while the crawl was finishing: the cancelled state stands, and its partial result is kept out
        job["status"] = response.status
        job["progress"] = 1.0
        job["pages_discovered"] = result.pages_crawled
        job["pages_completed"] = result.pages_crawled
        job["result"] = response.model_dump()
        job["error"] = result.error
    except Exception as exc:  # noqa: BLE001
        if job["status"] != "cancelled":
            job["status"] = "error"
            job["error"] = str(exc)
    finally:
        CRAWLERS.pop(job_id, None)


@app.on_event("shutdown")
async def _shutdown():
    for crawler in CRAWLERS.values():
        crawler.cancel()
