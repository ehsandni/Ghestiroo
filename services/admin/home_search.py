"""Home search controls need names, not complete price and room inventories."""
from fastapi import Depends, HTTPException
from sqlalchemy import select

from .catalog_fields import definitions, public_details
from .db import session
from .hotel_rules import stay_values, today
from .models import Catalog


def register_home_search(app):
    @app.get("/internal/home-search/{service}")
    def home_search(service: str, db=Depends(session, scope="function")):
        if service not in {"tour", "hotel"}:
            raise HTTPException(404)
        kind = "tours" if service == "tour" else "hotels"
        keys = ["scope", "origin", "destination", "airline"] if service == "tour" else ["scope", "destination", "country", "province", "city"]
        # Project only scalar metadata: large dated_rates/room_offers JSON arrays
        # never cross the database connection or enter this response.
        query = select(
            *[Catalog.details[key].as_string().label(key) for key in keys],
        ).where(Catalog.kind == kind, Catalog.status == "published")
        # Tour controls use unique values; unlike hotel counts, duplicate
        # combinations do not contribute any information to these controls.
        if service == "tour": query = query.distinct()
        rows = db.execute(query).mappings()
        relations = db.execute(select(
            Catalog.id, Catalog.kind, Catalog.title,
            Catalog.details["country"].as_string().label("country"),
        ).where(Catalog.kind.in_(["countries", "destinations", "airlines"]), Catalog.status == "published")).mappings().all()
        countries = {r["id"]: r for r in relations if r["kind"] == "countries"}
        destinations = {r["id"]: r for r in relations if r["kind"] == "destinations"}
        names = {r["id"]: r["title"] for r in relations
                 if r["kind"] != "destinations" or service != "tour" or r["country"] in countries}
        fields, items = definitions(db, kind), []
        text = lambda value: value.strip() if isinstance(value, str) else ""
        for row in rows:
            details = public_details(db, kind, dict(row), fields)
            if details.get("scope") not in {"domestic", "international"}:
                continue
            if service == "tour":
                items.append(dict(scope=details["scope"], origin=text(details.get("origin")),
                                  destination=names.get(details.get("destination"), ""),
                                  carrier=names.get(details.get("airline"), "")))
            else:
                destination = destinations.get(details.get("destination"))
                country = countries.get(details.get("country") or (destination["country"] if destination else ""))
                items.append(dict(scope=details["scope"], province=details.get("province") or "",
                                  city=details.get("city") or (destination["title"] if destination else ""),
                                  country=country["title"] if country else ""))
        result = {"items": items, "today": today().isoformat()}
        if service == "hotel":
            result["stay"] = stay_values()
        return result
