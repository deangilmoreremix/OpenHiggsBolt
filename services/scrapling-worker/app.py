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

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel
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
import durable_checkpoint

app = FastAPI(title="SmartVideo Personalization Discovery", version="1.0.0")

# In-memory job store (persisted via checkpoints on disk). In production this
# would be backed by Redis/Supabase; checkpoints survive worker restarts.
JOBS: dict[str, dict] = {}
CRAWLERS: dict[str, ScraplingCrawler] = {}

CHECKPOINT_DIR = "/tmp/scrapling_checkpoints"


def _new_job_id() -> str:
    return f"job_{uuid.uuid4().hex[:16]}"


def _secret() -> str:
    return os.environ.get("BEAM_DISCOVERY_SECRET") or os.environ.get("INTERNAL_FUNCTION_SECRET") or ""


async def require_service_token(x_internal_service_token: str = Header(default="")) -> None:
    """Server-to-server auth. Fails closed: with no secret configured every call is refused."""
    expected = _secret()
    if not expected or not hmac.compare_digest(x_internal_service_token.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Unauthorized")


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
        profile_sections=req.profile_sections,
        include_assets=req.include_assets,
        cache_reuse=req.cache_reuse,
        checkpoint_dir=CHECKPOINT_DIR,
        job_id=job_id,
        include_sections=[x.lower().strip('/ ') and '/' + x.lower().strip('/ ') for x in req.include_sections],
        exclude_sections=[x.lower().strip('/ ') and '/' + x.lower().strip('/ ') for x in req.exclude_sections],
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
        # A restart (scale to zero, redeploy) empties JOBS. If a checkpoint was saved, say so: posting the same
        # job id to /discover again resumes from it instead of starting over.
        checkpoint = await asyncio.to_thread(durable_checkpoint.load_checkpoint, job_id)
        if checkpoint is not None:
            return JobStatusResponse(
                job_id=job_id,
                status="interrupted",
                pages_discovered=int(checkpoint.get("pages_crawled", 0)),
                pages_completed=int(checkpoint.get("pages_crawled", 0)),
                partial_results=True,
                checkpoint_available=True,
            )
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


class CancelRequest(BaseModel):
    job_id: str


@app.post("/discover/cancel", dependencies=[Depends(require_service_token)])
async def discover_cancel(body: CancelRequest):
    # The Netlify client posts {"job_id": ...} as JSON.
    job_id = body.job_id
    crawler = CRAWLERS.get(job_id)
    if crawler is None:
        raise HTTPException(status_code=404, detail="Job not found")
    crawler.cancel()
    job = JOBS.get(job_id)
    if job:
        job["status"] = "cancelled"
    return {"ok": True, "job_id": job_id}


async def _run_crawl(job_id: str, website_url: str) -> None:
    crawler = CRAWLERS.get(job_id)
    job = JOBS.get(job_id)
    if crawler is None or job is None:
        return

    start = time.monotonic()

    def on_progress(partial: CrawlResult, pages_known: int) -> None:
        """Keep what is found so far where the status poll can read it (shown before the crawl ends)."""
        if job["status"] in ("complete", "error"):
            return
        budget = max(1, crawler.config.max_pages)
        job["pages_discovered"] = max(pages_known, partial.pages_crawled)
        job["pages_completed"] = partial.pages_crawled
        job["progress"] = round(min(0.95, partial.pages_crawled / max(budget, job["pages_discovered"])), 3)
        job["partial_results"] = True
        job["checkpoint_available"] = durable_checkpoint.is_configured()
        job["result"] = DiscoveryResponse(
            job_id=job_id,
            status="running",
            depth=crawler.config.depth,
            pages_crawled=partial.pages_crawled,
            raw_candidates=partial.raw_candidates,
            discovered_assets=list(partial.assets)[: crawler.config.max_assets],
            business_profile=None,
            duration_ms=int((time.monotonic() - start) * 1000),
        ).model_dump()

    crawler.on_progress = on_progress

    if job["status"] != "cancelled":  # a cancel that arrives before startup must stick
        job["status"] = "running"
    job["progress"] = 0.0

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

        if job["status"] != "cancelled":  # keep an accepted cancellation; the partial result is still stored
            job["status"] = response.status
        job["progress"] = 1.0
        job["pages_discovered"] = result.pages_crawled
        job["pages_completed"] = result.pages_crawled
        job["partial_results"] = False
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
