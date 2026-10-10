"""Clearly labelled rail fixtures, used only with a disposable test database."""
from services.admin.models import Catalog

def seed(db, prefix="rail-test-"):
    def add(key,kind,title,details,status="published"):
        record=Catalog(id=prefix+key,kind=kind,title=title,status=status,currency="IRT",details=details)
        db.add(record);db.flush();return record
    carrier=add("carrier","airlines","شرکت ریلی آزمایشی",{"transport":"train"})
    policy=add("policy","train-policies","قواعد آزمایشی؛ مبنای فروش نیست",dict(source="https://www.fadaktrains.com/rules",reviewed_on="2026-10-10",valid_from="2026-01-01",valid_until="2031-12-31",confirmed=True,infant_months=24,child_months=144,companion_years=12,max_people=12,infants_per_companion=0,infant_seat=True,private_infant_seat=True,women=True,men=True,quota_exception_months=0,deposit_bps=3000,interest_bps=600,body="قواعد صرفاً برای آزمون: کودک ۲ تا کمتر از ۱۲؛ نوزاد کمتر از ۲ سال. دربست برای نوزاد هم جایگاه دارد. شماره کوپه پس از بررسی مشخص می‌شود.",finance_terms="طرح نمونه آزمایشی؛ پیش‌پرداخت ۳۰٪ و سود ساده ماهانه ۶٪ روی مانده اولیه."))
    stations={key:add(key,"train-stations",title,{"city":city,"aliases":aliases}) for key,title,city,aliases in [("tehran","راه‌آهن تهران","تهران","تهران Tehran"),("mashhad","راه‌آهن مشهد","مشهد","مشهد Mashhad"),("qom","ایستگاه مرکزی قم","قم","قم Qom"),("yazd","راه‌آهن یزد","یزد","يزد Yazd"),("shiraz","راه‌آهن شیراز","شیراز","شيراز Shiraz"),("rasht","راه‌آهن رشت","رشت","رشت Rasht")]}
    vehicle=add("vehicle","train-vehicles","قطار سپید · نمونه",dict(carrier=carrier.id,number="TEST-101",wagon="compartment",beds=4,grade="چهارستاره",amenities="تهویه مطبوع\nپریز برق\nسرویس خواب"))
    saloon=add("saloon","train-vehicles","قطار سالنی · نمونه",dict(carrier=carrier.id,number="TEST-202",wagon="saloon",grade="اقتصادی",amenities="تهویه مطبوع"))
    base=dict(vehicle=vehicle.id,origin_station=stations["tehran"].id,destination_station=stations["mashhad"].id,departure="2030-01-10",time="21:00",arrival_date="2030-01-11",arrival="08:00",availability="available",capacity_known=True,capacity=12,quota="general",private_compartment=True,whole_compartments=3,booking_deadline="2030-01-10",policy=policy.id,tariff_confirmed=True,price_source="TEST ONLY",price_valid_until="2030-01-10",adult_fare=2_000_000,child_fare=1_000_000,infant_fare=200_000,infant_seat_fare=1_000_000,empty_fare_confirmed=True,empty_fare=1_650_000,extras=[dict(code="meal",title="وعده غذا (نمونه)",amount=200000,payment="upfront",conditions="مبلغ برای کل درخواست در این مسیر")],stops=[dict(station="سمنان",time="23:00",description="توقف ثبت‌شده نمونه")],catering="میان‌وعده نمونه",luggage="شرایط بار آزمایشی",documents="ایرانیان: کد ملی؛ اتباع داخلی: گذرنامه معتبر.",station_rules="زمان حضور طبق تأیید عملیات.",refund_rules="این متن و تعرفه صرفاً برای آزمون هستند.",change_rules="پس از بررسی ظرفیت توسط کارشناس.",body="اطلاعات این قطار در محیط آزمایش ساخته شده و پیشنهاد واقعی نیست.")
    outward=add("out","trains","تهران به مشهد · نمونه",base)
    inward=add("back","trains","مشهد به تهران · نمونه",{**base,"origin_station":stations["mashhad"].id,"destination_station":stations["tehran"].id,"departure":"2030-01-15","arrival_date":"2030-01-16","booking_deadline":"2030-01-15","price_valid_until":"2030-01-15"})
    for key in ("qom","yazd","shiraz","rasht"):
        extra={"destination_station":stations[key].id}
        if key=="qom":extra.update(vehicle=saloon.id,private_compartment=False,arrival_date="2030-01-10",arrival="22:30")
        add(key+"-offer","trains","تهران به "+stations[key].details["city"]+" · نمونه",{**base,**extra})
    inquiry=add("inquiry","trains","قطار استعلامی · نمونه",{**base,"availability":"on_request","tariff_confirmed":False,"policy":"","private_compartment":False})
    sold=add("sold","trains","قطار تکمیل ظرفیت · نمونه",{**base,"availability":"sold_out","capacity":0})
    draft=add("draft","trains","پیش‌نویس مخفی",base,"draft")
    add("intro","train-content","از مسیر سفر لذت ببر.",dict(placement="intro",summary="پیش‌نمایش آزمایشی · تمام برنامه‌ها، قیمت‌ها و قوانین این محیط نمونه‌اند و مبنای فروش نیستند."))
    add("guide","train-content","مسیر روشن، پرداخت روشن",dict(placement="guide",body="ابتدا مسیر و مسافران را انتخاب کن. بعد از بررسی شرایط و قیمت، درخواست برای کارشناس سفر ارسال می‌شود."))
    add("faq","train-content","انتخاب قطار به معنی رزرو قطعی است؟",dict(placement="faq",body="ثبت درخواست برای بررسی ظرفیت و شرایط است. صدور پس از طی فرایند مالی و تأیید عملیات انجام می‌شود."))
    return dict(out=outward,back=inward,policy=policy,vehicle=vehicle,carrier=carrier,stations=stations,inquiry=inquiry,sold=sold,draft=draft)
