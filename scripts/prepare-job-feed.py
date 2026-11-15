#!/usr/bin/env python3

import gzip
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit


REQUIRED_FIELDS = ("id", "title", "company", "location", "url")
MAX_OBSERVATION_AGE = timedelta(hours=3)


def is_usable_job(record: object) -> bool:
    if not isinstance(record, dict):
        return False
    if not all(
        isinstance(record.get(field), str) and record[field].strip()
        for field in REQUIRED_FIELDS
    ):
        return False
    return urlsplit(record["url"]).scheme in {"http", "https"}


def is_recently_observed(record: object, updated_at: datetime) -> bool:
    if not isinstance(record, dict) or not isinstance(record.get("last_seen"), str):
        return False
    try:
        last_seen = datetime.fromisoformat(record["last_seen"].replace("Z", "+00:00"))
    except ValueError:
        return False
    if last_seen.tzinfo is None:
        last_seen = last_seen.replace(tzinfo=timezone.utc)
    return abs(updated_at - last_seen) <= MAX_OBSERVATION_AGE


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("Usage: prepare-job-feed.py INPUT_JSON OUTPUT_GZ")

    source = Path(sys.argv[1])
    destination = Path(sys.argv[2])
    source_bytes = source.read_bytes()
    payload = json.loads(source_bytes)
    if not isinstance(payload, dict) or not isinstance(payload.get("jobs"), list):
        raise SystemExit("Scraper output must be a JSON object with a jobs array.")
    metadata = payload.get("metadata")
    if not isinstance(metadata, dict) or not isinstance(metadata.get("last_updated"), str):
        raise SystemExit("Scraper output must include metadata.last_updated.")
    try:
        updated_at = datetime.strptime(metadata["last_updated"], "%Y-%m-%d %H:%M UTC").replace(
            tzinfo=timezone.utc
        )
    except ValueError as error:
        raise SystemExit("Scraper output has an invalid metadata.last_updated value.") from error

    jobs = payload["jobs"]
    if not any(
        is_usable_job(record) and is_recently_observed(record, updated_at)
        for record in jobs
    ):
        raise SystemExit(
            "Scraper output contains no usable listings observed in this run; refusing to publish."
        )

    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(gzip.compress(source_bytes, compresslevel=9, mtime=0))
    print(f"Prepared {len(jobs)} listings for publishing.")


if __name__ == "__main__":
    main()
