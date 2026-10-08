"""Copy legacy account profiles once, without replacing newer database values."""
import hashlib
import json
import os
from pathlib import Path
from sqlalchemy import select, update
from .models import WebsiteUser

LIMITS = {"address": 500, "postalCode": 10, "birthDate": 10, "gender": 20, "nationalId": 10}


def import_profiles(db):
    directory = os.getenv("WEBSITE_PROFILE_DIR")
    if not directory:
        return 0
    root = Path(directory)
    if not root.exists() and root.parent.is_dir():
        return 0  # A new installation may not have any saved profiles yet.
    if not root.is_dir():
        raise RuntimeError("Website profile directory is unavailable; check the data volume.")
    imported = 0
    for identifier in db.scalars(select(WebsiteUser.id).where(WebsiteUser.profile_data.is_(None))):
        path = root / (hashlib.sha256(identifier.encode()).hexdigest() + ".json")
        try:
            # Bound reads and do not print personal data in deployment logs.
            with path.open("rb") as source:
                raw = source.read(8193)
            if len(raw) > 8192:
                raise ValueError()
            stored = json.loads(raw)
            profile = stored["profile"]
            if stored["version"] != 1 or not isinstance(profile, dict) or set(profile) != set(LIMITS):
                raise ValueError()
            if any(not isinstance(profile[k], str) or len(profile[k]) > limit for k, limit in LIMITS.items()):
                raise ValueError()
            if profile["gender"] == "other":
                profile["gender"] = ""
        except FileNotFoundError:
            continue
        except (OSError, ValueError, KeyError, TypeError):
            raise RuntimeError("A legacy account profile could not be imported; original files were preserved.") from None
        result = db.execute(update(WebsiteUser).where(WebsiteUser.id == identifier, WebsiteUser.profile_data.is_(None)).values(profile_data=profile))
        imported += result.rowcount
    return imported
