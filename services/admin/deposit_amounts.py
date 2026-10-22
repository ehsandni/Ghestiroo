"""Exact IRT down payments. No conversion to a rounded percentage."""
from .finance import fail, INSTALLMENT_MONTHS

MAX_MONEY = 9_000_000_000_000


def bounds(cash, upfront=0):
    if type(cash) is not int or not 0 < cash <= MAX_MONEY or type(upfront) is not int or not 0 <= upfront < cash:
        fail("مبنای قیمت نقدی معتبر نیست.")
    return max((cash * 30 + 99) // 100, upfront), cash * 90 // 100


def quote(cash, down, interest_bps, months, upfront=0):
    low, high = bounds(cash, upfront)
    if type(down) is not int or not low <= down <= high:
        fail(f"پیش‌پرداخت باید از {low:,} تا {high:,} تومان باشد.")
    if type(months) is not int or months not in INSTALLMENT_MONTHS or type(interest_bps) is not int or not 0 <= interest_bps <= 10000:
        fail("پارامترهای اقساط معتبر نیست.")
    # Upfront extras are already included in cash and down. Only the remainder
    # is financed; use integer half-up arithmetic, even for a one-toman change.
    numerator, denominator = (cash - down) * (10000 + interest_bps * months), 10000 * months
    monthly = (2 * numerator + denominator) // (2 * denominator)
    total = down + months * monthly
    if monthly <= 0 or total > MAX_MONEY: fail("مبلغ طرح اقساط خارج از محدوده مجاز است.")
    return dict(cash=cash, down_payment=down, monthly_installment=monthly, total=total, months=months, currency="IRT")
