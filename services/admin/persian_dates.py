"""Bounded Jalali input conversion using Borkowski's calendar cycle table.

Cycle calculation adapted from jalaali-js (MIT; licenses/jalaali-js.txt).
Date arithmetic after Farvardin 1 uses Python's Gregorian date type.
"""
import re
from datetime import date, timedelta
from .finance import fail
from .occupancy_pricing import TRANSLATION

BREAKS = (-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210,
          1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178)


def new_year(year):
    gy, leaps, previous = year + 621, -14, BREAKS[0]
    for boundary in BREAKS[1:]:
        jump = boundary - previous
        if year < boundary: break
        leaps += jump//33*8 + (jump % 33)//4
        previous = boundary
    offset = year - previous
    leaps += offset//33*8 + (offset % 33 + 3)//4
    if jump % 33 == 4 and jump-offset == 4: leaps += 1
    gregorian = gy//4 - ((gy//100+1)*3)//4 - 150
    return date(gy, 3, 20+leaps-gregorian)


def departure_date(value):
    value = str(value or "").translate(TRANSLATION).strip()
    if not re.fullmatch(r"\d{4}[-/]\d{1,2}[-/]\d{1,2}", value):
        fail("تاریخ حرکت شمسی را مانند 1405/05/10 وارد کنید.")
    year, month, day = map(int, re.split("[-/]", value))
    try:
        if 2000 <= year <= 2256: return date(year, month, day).isoformat()
        if not 1300 <= year <= 1633 or not 1 <= month <= 12: raise ValueError()
        start = new_year(year)
        maximum = 31 if month <= 6 else 30 if month <= 11 else (new_year(year+1)-start).days-336
        if not 1 <= day <= maximum: raise ValueError()
        offset = (month-1)*31 if month <= 6 else 186+(month-7)*30
        return (start+timedelta(days=offset+day-1)).isoformat()
    except ValueError: fail("تاریخ حرکت معتبر نیست؛ کبیسه و تعداد روزهای ماه را بررسی کنید.")
