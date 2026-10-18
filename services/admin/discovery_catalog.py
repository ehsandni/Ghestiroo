"""Optional presentation-only artwork; booking, prices and Excel are unchanged."""
from copy import deepcopy


def configure(catalog, f):
    for kind in ("hotels", "tours", "tickets", "trains"):
        fields = catalog[kind]["fields"]
        for field in fields:
            if field["key"] == "featured":
                field["help"] = "با فعال‌کردن این گزینه، خدمت در پیشنهادهای منتخب قرار می‌گیرد؛ عکس آن از فیلد تصویر کارت منتخب انتخاب می‌شود."
        if any(field["key"] == "discovery_image" for field in fields):
            continue
        position = next((i + 1 for i, field in enumerate(fields) if field["key"] == "image"), len(fields))
        fields.insert(position, f(
            "discovery_image", "تصویر کارت منتخب", "file",
            help="اختیاری؛ عکس مستقل کارت در بخش پیشنهادهای منتخب صفحه سفر. عکس اصلی و گالری تغییر نمی‌کنند. اگر خالی باشد، عکس اصلی استفاده می‌شود."))
    for kind in ("travel-regions", "countries", "destinations"):
        catalog[kind]["fields"] = deepcopy(catalog[kind]["fields"])
        for field in catalog[kind]["fields"]:
            if field["key"] == "image":
                field.update(label="تصویر کارت مقصد", help="عکس کارت استان، کشور یا شهر در صفحات سفر؛ برای هر مقصد عکس دلخواه بارگذاری کنید. تصویر محدوده سفر بر عکس کشور و شهر اولویت دارد.")
