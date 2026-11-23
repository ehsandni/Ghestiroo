"""Origin-relative public links while native record identifiers stay unchanged."""

import re
import unicodedata
from urllib.parse import quote


def name_part(value, latin=False):
    if not isinstance(value, str):
        return ""
    characters = unicodedata.normalize("NFKD" if latin else "NFC", value).lower()
    if latin:
        characters = "".join(char for char in characters if not unicodedata.category(char).startswith("M"))
    return re.sub(r"[\W_]+", "-", characters).strip("-")[:72].rstrip("-")


def record_path(family, record_id, title, english_name=None):
    part = name_part(english_name, latin=True) or name_part(title)
    segment = f"{quote(part, safe='')}--{record_id}" if part else record_id
    return f"/{family}/{segment}"
