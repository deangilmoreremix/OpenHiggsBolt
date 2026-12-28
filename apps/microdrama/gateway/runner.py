"""Runs ONE upstream AI Micro Drama job in its own process.

Upstream reads MUAPI_KEY from the environment, so a process per job gives every user their own key
without editing upstream. Progress events are appended to events.jsonl in the job directory (cwd).
"""
import asyncio
import json
import os
import sys

sys.path.insert(0, os.environ.get("MICRODRAMA_UPSTREAM") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "upstream", "server"))


async def main() -> None:
    import api  # upstream server/api.py; creates ./outputs in the job directory

    req = api.GenerateRequest(**json.load(sys.stdin))
    queue: asyncio.Queue = asyncio.Queue()
    api.jobs["job"] = {"status": "running", "events": [], "video_url": None, "error": None, "queue": queue}
    task = asyncio.create_task(api.run_pipeline("job", req))
    with open("events.jsonl", "a", encoding="utf-8") as log:
        while (event := await queue.get()) is not None:
            log.write(json.dumps(event) + "\n")
            log.flush()
    await task


if __name__ == "__main__":
    asyncio.run(main())
