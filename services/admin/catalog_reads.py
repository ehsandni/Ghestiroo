"""Batch related records while retaining SQLAlchemy's request-local identity map."""
from sqlalchemy import select

from .models import Catalog


REFERENCE_KEYS = {
    "hotels", "airline", "country", "destination", "origin_country",
    "destination_country", "carrier_id", "return_carrier_id", "hotel_id",
    "stay_destination",
}


def related_records(db, details):
    """Return strong references; callers keep them alive for their read operation.

    Session's identity map uses weak references. Without this list, repeated
    db.get() calls for tariff rows can reload the same hotel hundreds of times.
    Nothing is cached between requests, and normal validation still runs.
    """
    identifiers, pending = set(), list(details)
    while pending:
        value = pending.pop()
        if isinstance(value, dict):
            for key, item in value.items():
                if key in REFERENCE_KEYS:
                    values = item if isinstance(item, list) else [item]
                    identifiers.update(v for v in values if isinstance(v, str) and v)
                if isinstance(item, (dict, list)):
                    pending.append(item)
        elif isinstance(value, list):
            pending.extend(item for item in value if isinstance(item, (dict, list)))
    records, missing = [], []
    for identifier in sorted(identifiers):
        row = db.identity_map.get(db.identity_key(Catalog, identifier))
        if row is None:
            missing.append(identifier)
        else:
            records.append(row)
    for start in range(0, len(missing), 500):
        records.extend(db.scalars(select(Catalog).where(Catalog.id.in_(missing[start:start + 500]))))
    return records
