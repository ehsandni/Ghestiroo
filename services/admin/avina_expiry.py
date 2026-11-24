"""Read-time departure checks for Avina catalog sales and public results."""

from datetime import date, datetime
from zoneinfo import ZoneInfo


TEHRAN = ZoneInfo('Asia/Tehran')


def timestamp(value: str) -> datetime:
    result = datetime.fromisoformat(value)
    if result.utcoffset() is None:
        raise ValueError('Timestamp must include an offset')
    return result


def departure_is_current(value, at, local_day=None):
    """Prefer an offset-aware instant; keep a date-only departure until local midnight."""
    try:
        return timestamp(value) > at
    except (TypeError, ValueError):
        try:
            return date.fromisoformat(local_day) >= at.astimezone(TEHRAN).date()
        except (TypeError, ValueError):
            return False


def flight_is_current(flight, at):
    outbound = flight['outbound']
    inbound = flight['inbound']
    return departure_is_current(outbound['departure'], at) and (
        not inbound or departure_is_current(inbound['departure'], at)
    )
