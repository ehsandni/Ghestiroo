"""Owner-maintained IRT settlement rates; never guess a missing conversion."""
import hashlib
import json
from .models import Setting
from .finance import fail, installment_quote

CURRENCIES = {"USD": "دلار آمریکا", "EUR": "یورو", "TRY": "لیر ترکیه"}
MAX_MONEY = 9_000_000_000_000


def rates(db):
    setting = db.get(Setting, "exchange")
    value = setting.value if setting else {}
    return {"rates": {key: value.get(key, 0) if type(value.get(key)) is int and 0 <= value[key] <= 1_000_000_000 else 0 for key in CURRENCIES},
            "updated_at": value.get("updated_at", "")}


def conversion(db, currency, required=False):
    if currency == "IRT": return {"currency": "IRT", "rate": 1, "updated_at": "", "revision": "IRT"}
    data = rates(db)
    rate = data["rates"].get(currency, 0)
    if not rate:
        if required: fail("نرخ تبدیل این ارز به تومان هنوز در پنل ثبت نشده است؛ پرداخت فعال نیست.")
        return None
    revision = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()
    return {"currency": currency, "rate": rate, "updated_at": data["updated_at"], "revision": revision}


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
