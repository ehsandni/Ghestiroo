"""Owner-maintained IRT settlement rates; never guess a missing conversion."""
import hashlib
import json
import re
from copy import deepcopy
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from .models import Setting, now
from .finance import audit, fail, installment_quote

CURRENCIES = {"USD": "دلار آمریکا", "EUR": "یورو", "TRY": "لیر ترکیه"}
MAX_MONEY = 9_000_000_000_000


def currency_state(value, currency):
    """Read old flat rates without changing their previously active status."""
    amount = value.get(currency, 0)
    amount = amount if type(amount) is int and 0 <= amount <= 1_000_000_000 else 0
    metadata = value.get("currencies", {}).get(currency, {})
    saved_at = metadata.get("saved_at", value.get("updated_at", "") if amount else "")
    state = {"currency": currency, "label": CURRENCIES[currency], "amount": amount,
             "enabled": bool(amount and metadata.get("enabled", True) is True),
             "saved_at": saved_at, "status_changed_at": metadata.get("status_changed_at", "")}
    state["revision"] = hashlib.sha256(json.dumps(state, sort_keys=True).encode()).hexdigest()
    return state


def currency_cards(db):
    setting = db.get(Setting, "exchange")
    value = setting.value if setting else {}
    return [currency_state(value, currency) for currency in CURRENCIES]


def save_currency(db, user, data):
    currency, action = data.get("currency"), data.get("action")
    if currency not in CURRENCIES or action not in {"save", "enable", "disable"}:
        fail("ارز و عملیات معتبر انتخاب کنید.")
    query = select(Setting).where(Setting.key == "exchange").with_for_update().execution_options(populate_existing=True)
    setting = db.scalar(query)
    if setting is None:
        try:
            with db.begin_nested():
                setting = Setting(key="exchange", value={})
                db.add(setting)
                db.flush()
        except IntegrityError:
            setting = db.scalar(query)
    value = deepcopy(setting.value)
    previous = currency_state(value, currency)
    if data.get("revision") != previous["revision"]:
        raise HTTPException(409, "نرخ این ارز در صفحه دیگری تغییر کرده است؛ صفحه را تازه کنید. عدد واردشده شما حفظ شده است.")
    # Freeze each legacy timestamp before advancing the shared update time.
    metadata_by_currency = value.setdefault("currencies", {})
    for key in CURRENCIES:
        if key not in metadata_by_currency:
            legacy = currency_state(value, key)
            metadata_by_currency[key] = {name: legacy[name] for name in ("enabled", "saved_at", "status_changed_at")}
    stamp = now().isoformat()
    metadata = {"enabled": previous["enabled"], "saved_at": previous["saved_at"],
                "status_changed_at": previous["status_changed_at"]}
    if action == "save":
        raw = str(data.get("rate", "")).strip().translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٬", "01234567890123456789,"))
        if not re.fullmatch(r"(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)", raw):
            fail("نرخ را به صورت عدد صحیح نامنفی وارد کنید؛ مانند 300,000.")
        number = raw.replace(",", "").lstrip("0") or "0"
        if len(number) > 10 or int(number) > 1_000_000_000:
            fail("نرخ هر واحد ارز باید حداکثر ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان باشد.")
        amount = int(number)
        value[currency] = amount
        metadata["saved_at"] = stamp
        if not amount:
            metadata.update(enabled=False, status_changed_at=stamp)
    else:
        if action == "enable" and not previous["amount"]:
            fail("ابتدا یک نرخ بزرگ‌تر از صفر ثبت کنید، سپس آن را اعمال کنید.")
        metadata.update(enabled=action == "enable", status_changed_at=stamp)
    value.setdefault("currencies", {})[currency] = metadata
    value["updated_at"] = stamp
    setting.value = value
    current = currency_state(value, currency)
    audit(db, user.username, "exchange." + ("updated" if action == "save" else action + "d"), currency,
          json.dumps({"before": previous, "after": current}, ensure_ascii=False))
    return current


def rates(db):
    setting = db.get(Setting, "exchange")
    value = setting.value if setting else {}
    return {"rates": {key: state["amount"] if state["enabled"] else 0
                      for key in CURRENCIES for state in [currency_state(value, key)]},
            "updated_at": value.get("updated_at", "")}


def conversion(db, currency, required=False):
    if currency == "IRT": return {"currency": "IRT", "rate": 1, "updated_at": "", "revision": "IRT"}
    if currency not in CURRENCIES:
        if required: fail("ارز معتبر نیست.")
        return None
    setting = db.get(Setting, "exchange")
    state = currency_state(setting.value if setting else {}, currency)
    if not state["enabled"]:
        if required: fail("نرخ این ارز ثبت یا اعمال نشده است؛ پرداخت تا اعمال نرخ فعال نیست.")
        return None
    return {"currency": currency, "rate": state["amount"], "updated_at": state["saved_at"], "revision": state["revision"]}


def toman(amount, fx):
    result = amount * fx["rate"]
    if type(amount) is not int or not 0 < result <= MAX_MONEY: fail("معادل تومانی مبلغ خارج از محدوده مجاز است.")
    return result


def deposit(value, default=30):
    value = max(30, min(90, default)) if value is None else value
    if type(value) is not int or not 30 <= value <= 90: fail("پیش‌پرداخت باید بین ۳۰ تا ۹۰ درصد مبلغ پایه باشد.")
    return value


def settlement(db, cash, currency, percent, interest, months):
    fx = conversion(db, currency, True)
    plan = installment_quote(toman(cash, fx), percent * 100, interest * 100, months=months, use_rounded_balance=True)
    return {**plan, "currency": "IRT", "exchange": fx, "deposit_percent": percent}
