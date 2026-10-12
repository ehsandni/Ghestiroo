"""Flight-only quotes. Never reinterpret a legacy manual price or a signed case."""
from .finance import fail
from .models import Setting

FLIGHT_PERIODS = (3, 4, 6, 9, 12)
DEFAULT_FLIGHT_MONTHS = 6
MAX_AMOUNT = 9_000_000_000_000


def default_flight_months(db):
    setting = db.get(Setting, "flight_installments")
    value = setting.value.get("default_months") if setting else None
    return value if type(value) is int and value in FLIGHT_PERIODS else DEFAULT_FLIGHT_MONTHS


def flight_plans(details):
    cash = details.get("cash_price", 0)
    if not cash:
        down, monthly = details.get("down_payment", 0), details.get("monthly_installment", 0)
        if any(type(n) is not int or not 0 < n <= MAX_AMOUNT for n in (down, monthly)):
            fail("پیش‌پرداخت و مبلغ قسط پرواز معتبر نیست.")
        total = down + 12 * monthly
        if details.get("installment_months", 12) != 12 or total > MAX_AMOUNT:
            fail("شرایط طرح قدیمی پرواز معتبر نیست.")
        return [dict(months=12, price=total, down_payment=down, monthly_installment=monthly)]
    deposit = details.get("deposit_percent", 30)
    interest = details.get("monthly_interest_percent", 6)
    if any(type(n) is not int for n in (cash, deposit, interest)) or not 0 < cash <= MAX_AMOUNT or not 0 < deposit < 100 or not 0 <= interest <= 100:
        fail("قیمت نقدی، درصد پیش‌پرداخت یا سود ماهانه پرواز معتبر نیست.")
    def rounded(n, d): return (2 * n + d) // (2 * d)
    down = rounded(cash * deposit, 100)
    plans = []
    for months in FLIGHT_PERIODS:
        # Exact unrounded principal; simple interest, then round half up once.
        monthly = rounded(cash * (100 - deposit) * (100 + interest * months), 10000 * months)
        total = down + months * monthly
        if down <= 0 or monthly <= 0 or total > MAX_AMOUNT:
            fail("مبلغ یکی از دوره‌های اقساط پرواز خارج از محدوده مجاز است.")
        plans.append(dict(months=months, price=total, down_payment=down, monthly_installment=monthly))
    return plans
