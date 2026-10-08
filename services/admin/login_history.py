"""Seven-day event retention, independent of permanent account/login metadata."""
import asyncio
import logging
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from sqlalchemy import delete
from .db import SessionLocal
from .models import WebsiteLoginEvent

RETENTION = timedelta(days=7)
TEHRAN = ZoneInfo("Asia/Tehran")


def login_cutoff(activity, at):
    if activity == "today":
        return at.astimezone(TEHRAN).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
    if activity == "48h":
        return at - timedelta(hours=48)
    if activity == "7d":
        return at - RETENTION
    return None


def prune_login_events(db, at=None):
    cutoff = (at or datetime.now(timezone.utc)) - RETENTION
    return db.execute(delete(WebsiteLoginEvent).where(WebsiteLoginEvent.occurred_at < cutoff)).rowcount


def sweep_login_events():
    with SessionLocal.begin() as db:
        prune_login_events(db)


async def retention_loop():
    # Run on startup and every minute, even when nobody visits the admin panel.
    while True:
        try:
            await asyncio.to_thread(sweep_login_events)
        except Exception:
            logging.getLogger(__name__).error("Login history cleanup failed; retrying in one minute.")
        await asyncio.sleep(60)
