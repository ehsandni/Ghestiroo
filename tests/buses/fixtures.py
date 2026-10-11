"""Explicit fixtures, never imported by production or written to shared storage."""
from copy import deepcopy
from services.admin.models import Catalog
from services.admin.bus_schema import SCHEMA
from services.admin.bus_rules import validate


def seed(db):
    rows = {}
    def add(identifier, kind, title, details, status="published"):
        values = {f["key"]:deepcopy(f["default"]) for f in SCHEMA[kind][1]}
        for f in SCHEMA[kind][1]:
            if f["type"] == "repeat": values[f["key"]] = []
            elif f["type"] == "number" and values[f["key"]] == "": values[f["key"]] = None
        values.update(details)
        validate(kind, values, status, rows)
        item = Catalog(id=identifier, kind="bus-"+kind, title=title, status=status, details=values)
        db.add(item); db.flush(); rows[identifier] = item
        return item
    add("tehran", "cities", "تهران", dict(country="IR", timezone="Asia/Tehran"))
    add("isfahan", "cities", "اصفهان", dict(country="IR", timezone="Asia/Tehran"))
    add("shiraz", "cities", "شیراز", dict(country="IR", timezone="Asia/Tehran"))
    add("istanbul", "cities", "استانبول", dict(country="TR", timezone="Europe/Istanbul"))
    for identifier, city, title in [("west", "tehran", "پایانه غرب"), ("south", "tehran", "پایانه جنوب"), ("kaveh", "isfahan", "پایانه کاوه"), ("karandish", "shiraz", "پایانه کاراندیش"), ("istanbul-terminal", "istanbul", "پایانه آزمایشی استانبول")]:
        add(identifier, "terminals", title, dict(city=city, address="نشانی آزمایشی؛ برای سفر واقعی استفاده نشود."))
    add("boarding-west", "points", "سکوی آزمایشی ۲", dict(terminal="west", address="نشانی محل سوارشدن آزمایشی"))
    add("company", "companies", "تعاونی آزمایشی مسیر", {})
    add("vip", "types", "اتوبوس ۲۵ صندلی", dict(model="مدل آزمایشی", grade="VIP"))
    add("normal", "types", "اتوبوس معمولی", dict(model="مدل آزمایشی دوم", grade="معمولی"))
    for identifier, columns, positions in [("layout-12", 4, [1,3,4]), ("layout-22", 5, [1,2,4,5])]:
        add(identifier, "layouts", "الگوی آزمایشی "+identifier, dict(columns=columns, driver_column=1, seats=[dict(number=str(r*len(positions)+i+1), row=r+1, column=c) for r in range(4) for i,c in enumerate(positions)]))
    add("policy", "policies", "قواعد صرفاً آزمایشی", dict(source="https://example.com/bus-test-policy", valid_until="2031-01-01", adult_age=18, max_dependents=2, seat_restrictions="none", terms="تمام قواعد و تعرفه‌های این پیش‌نمایش صرفاً برای آزمون‌اند و به هیچ شرکت واقعی نسبت داده نمی‌شوند.", bands=[
        dict(key="small",label="گروه آزمایشی بدون صندلی",min_age=0,max_age=1,seat="no",fare_bps=1000,companion="yes"),
        dict(key="young",label="گروه آزمایشی با صندلی",min_age=2,max_age=17,seat="yes",fare_bps=8000,companion="yes"),
        dict(key="adult",label="نرخ کامل آزمایشی",min_age=18,max_age=120,seat="yes",fare_bps=10000,companion="no")]))
    common = dict(max_passengers=6,scope="domestic",company="company",vehicle="vip",origin="west",destination="kaveh",boarding="boarding-west",departure="2030-01-10T23:00:00+03:30",arrival="2030-01-11T05:30:00+03:30",arrival_approximate="yes",duration_minutes=390,availability="available",inventory="snapshot",inventory_source="fixture only",inventory_updated="2026-01-01T00:00:00Z",inventory_until="2030-01-10T19:00:00Z",layout="layout-12",capacity=10,seat_states=[dict(number=str(i),status="reserved" if i==2 else "blocked" if i==3 else "free") for i in range(1,13)],policy="policy",currency="IRT",cash_price=1_000_000,price_source="fixture only",price_until="2030-01-10T19:00:00Z",amenities="پورت شارژ\nتهویه\nصندلی قابل تنظیم",attendance="زمان حضور آزمایشی؛ برای سفر واقعی ملاک نیست.",refund="قوانین استرداد نمونه آزمون؛ نرخ واقعی نیست.",extras=[dict(key="service",label="خدمت جانبی آزمایشی گروه",amount=100000,financed="yes"),dict(key="cash-extra",label="خدمت نقدی آزمایشی",amount=20000,financed="no")])
    add("bus-snapshot", "services", "سرویس آزمایشی تهران به اصفهان", common)
    manual = dict(common, origin="south", boarding="", departure="2030-01-10T08:00:00+03:30",arrival="2030-01-10T14:00:00+03:30", inventory="manual",layout="",seat_states=[],capacity=None,inventory_source="",inventory_updated="",inventory_until="",vehicle="normal")
    add("bus-manual", "services", "سرویس دستی آزمایشی", manual)
    add("bus-inquiry", "services", "سرویس استعلام آزمایشی", dict(manual,destination="karandish",policy="",cash_price=None,price_source="",price_until="",availability="on_request"))
    add("bus-full", "services", "سرویس تکمیل ظرفیت آزمایشی", dict(manual,availability="sold_out"))
    add("bus-draft", "services", "پیش‌نویس", {}, "draft")
    add("bus-foreign", "services", "سرویس خارجی آزمایشی", dict(manual,scope="international",destination="istanbul-terminal",currency="USD",cash_price=100,arrival="2030-01-11T09:00:00+03:00",duration_minutes=2970,border_note="زمان رسیدن تخمینی است؛ توقف مرزی قابل تغییر است.",extras=[]))
    add("intro", "page-content", "مسیر بعدی‌ات را انتخاب کن", dict(section="intro",body="پیش‌نمایش آزمایشی اتوبوس · تمام سرویس‌ها، قیمت‌ها و قواعد این محیط نمونه هستند."))
    for index, (title, body) in enumerate([("مسیرت را پیدا کن", "شهر یا پایانه را انتخاب کن و سرویس‌های منتشرشده را ببین."),("شرایط را شفاف ببین", "پایانه، امکانات و مبلغ گروه را پیش از ثبت درخواست بررسی کن."),("درخواستت را پیگیری کن", "کارشناس، ظرفیت و شرایط شرکت را بررسی می‌کند.")]):
        add("guide-"+str(index), "page-content", title, dict(section="guide",body=body))
    add("faq", "page-content", "انتخاب صندلی چه زمانی قطعی می‌شود؟", dict(section="faq",body="ثبت درخواست به معنی رزرو قطعی نیست. تخصیص با بررسی شرکت انجام می‌شود."))
    return rows
