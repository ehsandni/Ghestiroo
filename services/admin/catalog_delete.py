"""Permanent deletion of archived, unreferenced catalogue records only."""
from fastapi import HTTPException
from sqlalchemy import select, delete
from .models import Catalog, CatalogLink, Departure, Rate
from .db import Base
from .finance import audit


def contains(value, identifier):
    if isinstance(value, dict): return any(contains(v, identifier) for v in value.values())
    if isinstance(value, list): return any(contains(v, identifier) for v in value)
    return value == identifier


def permanently_delete(db, user, kind, identifier, version):
    item = db.scalar(select(Catalog).where(Catalog.id == identifier).with_for_update())
    if not item or item.kind != kind: raise HTTPException(404)
    if item.status != "archived": raise HTTPException(409, "ابتدا رکورد را به حذف‌شده‌ها منتقل کنید.")
    if str(item.version) != str(version): raise HTTPException(409, "رکورد تغییر کرده؛ فهرست را تازه کنید.")
    owned = {CatalogLink.__table__.name, Departure.__table__.name, Rate.__table__.name}
    for table in Base.metadata.tables.values():
        if table.name in owned: continue
        for column in table.columns:
            if any(f.target_fullname == "travel_records.id" for f in column.foreign_keys):
                if db.execute(select(column).where(column == identifier).limit(1)).first():
                    raise HTTPException(409, "این رکورد سابقه یا ارتباط عملیاتی دارد؛ حذف دائمی مجاز نیست.")
    if db.scalar(select(CatalogLink.source_id).where(CatalogLink.target_id == identifier, CatalogLink.source_id != identifier).limit(1)):
        raise HTTPException(409, "رکورد در خدمت دیگری استفاده شده و قابل حذف دائمی نیست.")
    for other in db.scalars(select(Catalog).where(Catalog.id != identifier)):
        if contains(other.details, identifier):
            raise HTTPException(409, "رکورد در اطلاعات خدمت دیگری استفاده شده است.")
    audit(db, user.username, "catalog.permanently_deleted", item.id, item.title)
    db.execute(delete(CatalogLink).where(CatalogLink.source_id == identifier))
    db.execute(delete(Departure).where(Departure.tour_id == identifier))
    db.execute(delete(Rate).where(Rate.record_id == identifier))
    db.delete(item)
