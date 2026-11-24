"""Retire departed offers without deleting purchase snapshots or catalogue links."""
import asyncio
import logging
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from sqlalchemy import func, select
from .db import SessionLocal
from .models import Catalog
from .finance import audit

TICKET_KINDS = ("tickets", "trains", "bus-services")
TEHRAN = ZoneInfo("Asia/Tehran")


def local_departure_cutoff(day, clock=None, zone=TEHRAN):
    try:
        civil_day = date.fromisoformat(day)
        if clock:
            departure_time = time.fromisoformat(clock)
            return datetime.combine(civil_day, departure_time, zone) if departure_time.tzinfo is None else None
        return datetime.combine(civil_day + timedelta(days=1), time.min, zone)
    except (TypeError, ValueError, OverflowError):
        return None


def departure_cutoff(record):
    """Use the origin's local departure time, or end of day for date-only offers."""
    if record.kind not in TICKET_KINDS:
        return None
    details = record.details or {}
    try:
        if record.kind == "bus-services":
            departure = datetime.fromisoformat(details["departure"])
            return departure if departure.utcoffset() is not None else None
        zone = ZoneInfo(details.get("origin_timezone") or "Asia/Tehran") if record.kind == "tickets" else TEHRAN
        return local_departure_cutoff(details.get("departure"), details.get("time"), zone)
    except (KeyError, TypeError, ValueError, OverflowError, ZoneInfoNotFoundError):
        # Incomplete drafts and corrupt legacy dates must never be guessed/deleted.
        return None


def ticket_has_departed(record, at=None):
    cutoff = departure_cutoff(record)
    return cutoff is not None and cutoff <= (at or datetime.now(timezone.utc))


def archive_expired_tickets(db, at=None):
    clock = at or datetime.now(timezone.utc)
    # Include tomorrow for origins up to UTC+14. Only due rows are locked; a
    # concurrent edit or another API worker can safely finish its own transaction.
    candidate_day = (clock.astimezone(timezone.utc) + timedelta(days=1)).date().isoformat()
    candidates = db.scalars(select(Catalog).where(
        Catalog.kind.in_(TICKET_KINDS), Catalog.status != "archived",
        func.substr(Catalog.details["departure"].as_string(), 1, 10) <= candidate_day,
    ).order_by(Catalog.id).with_for_update(skip_locked=True).execution_options(populate_existing=True))
    count = 0
    for item in candidates:
        if not ticket_has_departed(item, clock):
            continue
        item.status = "archived"
        audit(db, "system", "catalog.expired", item.id, item.kind + ": " + item.title)
        count += 1
    db.flush()
    return count


def sweep_expired_tickets():
    with SessionLocal.begin() as db:
        return archive_expired_tickets(db)


async def expiry_loop():
    # Startup sweep also catches departures missed while the service was stopped.
    while True:
        try:
            await asyncio.to_thread(sweep_expired_tickets)
        except Exception:
            logging.getLogger(__name__).error("Ticket expiry cleanup failed; retrying in one minute.")
        await asyncio.sleep(60)
