"""Explicit per-person hotel tariffs and the supplied tour workbook rules.

Amounts retain their original currency. Only the payable aggregate is rounded
to integer toman; missing tariffs are never interpreted as a free passenger.
"""
import re
from collections import defaultdict
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from .finance import fail, installment_quote
from .exchange import exact_rate, conversion, deposit, MAX_MONEY

GROUPS = {"double": "بزرگسال در اتاق دوتخته", "single": "بزرگسال در اتاق یک‌تخته",
          "extra": "بزرگسال با تخت اضافه", "child_bed": "کودک با تخت",
          "child_no_bed": "کودک بدون تخت", "infant": "نوزاد"}
MONEY_KEYS = (*GROUPS, "flight_adult", "flight_child", "flight_extra")
ALIASES = {"IRT": ("IRT", "تومان"), "USD": ("USD", "$", "دلار"),
           "EUR": ("EUR", "€", "یورو"), "TRY": ("TRY", "₺", "لیر")}
TRANSLATION = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def money(value, required=False):
    if value is None or str(value).strip() == "":
        if required: fail("نرخ دوتخته الزامی است.")
        return None
    if isinstance(value, bool): fail("مبلغ معتبر نیست.")
    raw = str(value).translate(TRANSLATION).strip().upper().replace("٬", ",").replace("٫", ".")
    found = []
    for currency, names in ALIASES.items():
        for name in names:
            if name in raw:
                raw = raw.replace(name, ""); found.append(currency)
    if len(found) > 1: fail("هر مبلغ فقط یک واحد پول داشته باشد.")
    currency = found[0] if found else "IRT"
    raw = raw.strip()
    if not re.fullmatch(r"(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?", raw):
        fail("مبلغ باید نامنفی و با جداکننده هزارگان معتبر باشد؛ مانند 32,000,000 یا €850.")
    try: amount = Decimal(raw.replace(",", ""))
    except InvalidOperation: fail("مبلغ معتبر نیست.")
    if amount > MAX_MONEY or currency == "IRT" and amount != amount.to_integral():
        fail("مبلغ تومانی باید صحیح و همه مبلغ‌ها در محدوده مجاز باشند.")
    return {"amount": format(amount.normalize(), "f"), "currency": currency}


def parts(row, group, *, nights=1):
    base = money(row.get(group), group == "double")
    if base is None: return None
    factor = nights if row.get("basis") == "person_night" else 1
    result = [{**base, "amount": str(Decimal(base["amount"]) * factor), "kind": "hotel"}]
    flight = None
    if group == "extra" and base["currency"] != "IRT":
        flight = money(row.get("flight_extra"))
        if flight is None: flight = money(row.get("flight_adult"))
    elif group in {"double", "single"}:
        flight = money(row.get("flight_adult"))
    elif group == "child_bed" or group == "child_no_bed" and base["currency"] != "IRT":
        flight = money(row.get("flight_child"))
        if flight is None: flight = money(row.get("flight_adult"))
    if flight is not None: result.append({**flight, "kind": "flight"})
    return result


def aggregate(parts):
    totals = defaultdict(Decimal)
    for part in parts: totals[part["currency"]] += Decimal(part["amount"])
    return [{"currency": currency, "amount": format(amount, "f")} for currency, amount in sorted(totals.items())]


def toman_quote(db, components, percent, interest, months):
    rates, missing, total = {}, [], Decimal(0)
    for component in aggregate(components):
        if not Decimal(component["amount"]): continue
        fx = conversion(db, component["currency"])
        if fx is None:
            missing.append(component["currency"]); continue
        rates[component["currency"]] = fx
        total += Decimal(component["amount"]) * exact_rate(fx)
    if missing: return {"settlement": None, "exchange_rates": rates, "missing_rates": missing}
    total = int(total.quantize(Decimal(1), rounding=ROUND_HALF_UP))
    if not 0 < total <= MAX_MONEY: fail("جمع تومانی پکیج باید مثبت و در محدوده مجاز باشد.")
    plan = installment_quote(total, deposit(percent)*100, interest*100, months=months, use_rounded_balance=True)
    return {"settlement": {**plan, "currency": "IRT"}, "exchange_rates": rates, "missing_rates": []}


def party_counts(value):
    if not isinstance(value, dict) or set(value)-set(GROUPS): fail("ترکیب مسافران معتبر نیست.")
    result = {key: value.get(key, 0) for key in GROUPS}
    if any(type(v) is not int or not 0 <= v <= 9 for v in result.values()) or not 1 <= sum(result.values()) <= 9:
        fail("مجموع مسافران باید بین ۱ تا ۹ نفر باشد.")
    if not sum(result[k] for k in ("double", "single", "extra")): fail("حداقل یک مسافر بزرگسال لازم است.")
    return result


def basket(db, row, party, *, nights, percent, interest, months, settle=False):
    party = party_counts(party)
    lines, all_parts = [], []
    for group, count in party.items():
        if not count: continue
        components = parts(row, group, nights=nights)
        if components is None: fail("نرخ «"+GROUPS[group]+"» برای این انتخاب اعلام نشده است.")
        total_parts = [{**p, "amount": str(Decimal(p["amount"])*count)} for p in components]
        all_parts += total_parts
        lines.append({"group": group, "label": GROUPS[group], "count": count,
                      "components": components, "per_person": aggregate(components), "total": aggregate(total_parts)})
    if any(Decimal(p["amount"]) > MAX_MONEY for p in aggregate(all_parts)): fail("جمع مبلغ ارز از محدوده مجاز بیشتر است.")
    return {"party": party, "travelers": sum(party.values()), "lines": lines, "components": aggregate(all_parts),
            **(toman_quote(db, all_parts, percent, interest, months) if settle else {})}
