"""Presentation metadata stays optional and separate from main imagery."""
from services.admin.catalog import CATALOG
from services.admin.bus_schema import SCHEMA
from services.admin.catalog_editor import MEDIA


def test_independent_card_artwork_is_optional_for_all_services():
    for kind in ("hotels", "tours", "tickets", "trains"):
        fields = [field for field in CATALOG[kind]["fields"] if field["key"] == "discovery_image"]
        assert len(fields) == 1
        assert fields[0]["type"] == "file"
        assert not fields[0]["required"] and not fields[0].get("publish_required")
        assert "عکس اصلی" in fields[0]["help"]
    bus_field = next(field for field in SCHEMA["services"][1] if field["key"] == "discovery_image")
    assert bus_field["type"] == "file" and not bus_field.get("required")
    assert "discovery_image" in MEDIA["keys"]


def test_region_artwork_labels_are_isolated_from_shared_main_image_fields():
    for kind in ("travel-regions", "countries", "destinations"):
        image = next(field for field in CATALOG[kind]["fields"] if field["key"] == "image")
        assert image["label"] == "تصویر کارت مقصد"
        assert "اولویت" in image["help"]
    hotel_image = next(field for field in CATALOG["hotels"]["fields"] if field["key"] == "image")
    assert hotel_image["label"] == "تصویر اصلی"
