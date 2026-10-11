"""Bulk changes affect catalog quotations only, never signed or proposed cases."""
from copy import deepcopy
from sqlalchemy import select
from .models import Catalog, Rate
from .catalog import CURRENCIES
from .catalog_service import integer
from .finance import fail, audit
from .flight_rules import validate_flight

PRICE_FIELDS={"price":"قیمت پایه", "flight_price":"هزینه جداگانه پرواز", "amount":"بزرگسال در بازه‌های هتل", "single":"یک‌تخته", "extra":"تخت اضافه", "child_bed":"کودک با تخت", "child_no_bed":"کودک بدون تخت", "infant":"نوزاد"}
PRICE_FIELDS.update(cash_price="قیمت نقدی پرواز (اقساط انتخابی)", down_payment="پیش‌پرداخت پرواز قدیمی", monthly_installment="مبلغ قسط پرواز قدیمی (۱۲ ماه)")

def change_prices(db, user, data):
    ids=set(data.getlist("products")); fields=set(data.getlist("fields"))
    amount=integer(data.get("amount")); method=data.get("method"); direction=data.get("direction")
    currency=data.get("currency","IRT")
    if not ids or not fields or not fields<=set(PRICE_FIELDS) or method not in {"percent","fixed"} or direction not in {"increase","decrease"}: fail("محصول، فیلد و روش تغییر معتبر انتخاب کنید.")
    if amount<=0 or (method=="percent" and amount>100): fail("مقدار تغییر باید مثبت و درصد حداکثر ۱۰۰ باشد.")
    if currency not in {c[0] for c in CURRENCIES}: fail("واحد پول معتبر انتخاب کنید.")
    items=list(db.scalars(select(Catalog).where(Catalog.id.in_(ids),Catalog.kind.in_(["tours","hotels","tickets","visas"]),Catalog.status!="archived").order_by(Catalog.id).with_for_update()))
    if len(items)!=len(ids): fail("همه محصولات انتخابی باید فعال و قابل قیمت‌گذاری باشند.")
    changed=0
    for item in items:
        details=deepcopy(item.details); changes=[]
        is_flight = item.kind == "tickets" and details.get("transport") == "flight"
        if is_flight and "price" in fields:
            fail("برای پرواز، پیش‌پرداخت و مبلغ هر قسط را تغییر دهید؛ جمع کل خودکار محاسبه می‌شود.")
        if is_flight and details.get("cash_price") and fields & {"down_payment", "monthly_installment"}:
            fail("برای پرواز با اقساط انتخابی، قیمت نقدی را تغییر دهید؛ پیش‌پرداخت و اقساط خودکار محاسبه می‌شوند.")
        def adjust(old, unit, label):
            if method=="fixed" and unit!=currency: return old
            delta=(old*amount+50)//100 if method=="percent" else amount
            new=max(0,old+delta*(1 if direction=="increase" else -1))
            if new>9_000_000_000_000: fail("قیمت حاصل بیش از سقف مجاز است.")
            if new!=old: changes.append(f"{label}: {old} → {new} {unit}")
            return new
        if "price" in fields: item.price=adjust(item.price,item.currency,"price")
        for key in fields-{"price","amount"}:
            if key in {"cash_price", "down_payment", "monthly_installment"} and not is_flight: continue
            if key in details and isinstance(details[key],int): details[key]=adjust(details[key],item.currency,key)
        if is_flight and changes:
            if item.details.get("cash_price") and not details.get("cash_price"):
                fail("قیمت نقدی پرواز با اقساط انتخابی باید مثبت بماند.")
            values = {"currency": item.currency, "status": item.status}
            validate_flight(details, values)
            item.price = values["price"]
        if item.kind=="hotels":
            for rate in db.scalars(select(Rate).where(Rate.record_id==item.id).with_for_update()):
                values=deepcopy(rate.details)
                for key in fields-{"price","flight_price"}:
                    if key in values: values[key]=adjust(integer(values[key]),rate.currency,rate.starts+":"+key)
                rate.details=values; rate.amount=integer(values.get("amount",rate.amount))
            db.flush()
            details["rates"]=[r.details for r in db.scalars(select(Rate).where(Rate.record_id==item.id).order_by(Rate.starts,Rate.id))]
        if changes:
            item.details=details; changed+=len(changes)
            audit(db,user.username,"price.changed",item.id,"; ".join(changes)[:12000])
    if not changed: fail("هیچ قیمت منطبق با فیلدها و واحد پول انتخابی پیدا نشد.")
    return changed
