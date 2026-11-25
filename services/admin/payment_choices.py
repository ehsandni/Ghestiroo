"""Reprice selected installment preferences from revalidated catalog prices."""
from .finance import fail, installment_quote
from .models import Catalog

def upfront_cost(db, snapshot, service):
    if service == "train": return snapshot["train"]["quote"]["upfront_extras"]
    if service == "bus":
        from .exchange import conversion, toman
        trip = snapshot["bus"]
        legs = [trip] + ([trip["return_leg"]] if trip.get("return_leg") else [])
        return sum(toman(leg["quote"]["money"]["upfront_extra"], conversion(db, leg["offer"]["currency"], True)) for leg in legs)
    return 0

def reprice(db, lead, plans, snapshots, percent, amount=None):
    if not plans: return plans, snapshots
    if amount is not None:
        return exact_reprice(db, lead, plans, snapshots, amount)
    if percent is None or lead.service in {"tour", "hotel"}: return plans, snapshots
    from .exchange import deposit
    percent = deposit(percent)
    output = []
    for plan in plans:
        snapshot = snapshots[plan["months"]]
        upfront = 0
        if lead.service == "flight":
            item = db.get(Catalog, snapshot["flight"]["id"])
            interest = item.details.get("monthly_interest_percent", 6) * 100
        elif lead.service == "train":
            trip = snapshot["train"]
            interest = trip["legs"][0]["policy"]["interest_bps"]
            upfront = trip["quote"]["upfront_extras"]
        elif lead.service == "bus":
            trip = snapshot["bus"]
            legs = [trip] + ([trip["return_leg"]] if trip.get("return_leg") else [])
            # Each direction has its own interest and integer rounding.
            quotes = []
            for leg in legs:
                item = db.get(Catalog, leg["offer"]["id"])
                money = leg["quote"]["money"]
                from .exchange import conversion, toman
                fx = conversion(db, leg["offer"]["currency"], True)
                quotes.append(installment_quote(toman(money["cash"], fx), percent * 100, item.details["interest_bps"], toman(money["upfront_extra"], fx), months=plan["months"], use_rounded_balance=True))
            output.append({**plan, "down_payment": sum(q["down_payment"] + q["upfront_extra"] for q in quotes), "monthly_installment": sum(q["monthly_installment"] for q in quotes), "total": sum(q["total"] for q in quotes)})
            continue
        else: fail("تنظیم پیش‌پرداخت این خدمت نیازمند پیشنهاد کارشناس است.")
        cash = plan.get("cash")
        if type(cash) is not int:
            if percent == 30:
                output.append(plan)
                continue
            fail("طرح ثابت این پیشنهاد قابل محاسبه مجدد نیست؛ شرایط کارشناس لازم است.")
        # Flights retain per-person rounding from their published tariff.
        count = lead.travelers if lead.service == "flight" else 1
        q = installment_quote((cash - upfront) // count, percent * 100, interest, months=plan["months"], use_rounded_balance=True)
        output.append({**plan, "down_payment": q["down_payment"] * count + upfront, "monthly_installment": q["monthly_installment"] * count, "total": q["total"] * count + upfront})
    return output, snapshots


def exact_reprice(db, lead, plans, snapshots, amount):
    from copy import deepcopy
    from .deposit_amounts import quote, bounds
    output, snapshots = [], deepcopy(snapshots)
    for plan in plans:
        cash, months = plan.get("cash"), plan["months"]
        snapshot = snapshots[months]
        if type(cash) is not int: fail("برای تغییر پیش‌پرداخت این پیشنهاد، قیمت نقدی کارشناس لازم است.")
        upfront = 0
        if lead.service == "flight":
            interest = db.get(Catalog, snapshot["flight"]["id"]).details.get("monthly_interest_percent", 6) * 100
        elif lead.service == "train":
            interest = snapshot["train"]["legs"][0]["policy"]["interest_bps"]
            upfront = snapshot["train"]["quote"]["upfront_extras"]
        elif lead.service in {"tour", "hotel"}:
            interest = db.get(Catalog, snapshot.get(lead.service, {})["id" if lead.service == "hotel" else "tour_id"]).details.get("monthly_interest_percent", 6) * 100
        elif lead.service == "bus":
            from .exchange import conversion, toman
            trip = snapshot["bus"]
            legs = [trip] + ([trip["return_leg"]] if trip.get("return_leg") else [])
            principals, extras, interests = [], [], []
            for leg in legs:
                fx = conversion(db, leg["offer"]["currency"], True)
                principals.append(toman(leg["quote"]["money"]["cash"], fx))
                extras.append(toman(leg["quote"]["money"]["upfront_extra"], fx))
                interests.append(db.get(Catalog, leg["offer"]["id"]).details["interest_bps"])
            upfront = sum(extras)
            low, high = bounds(cash, upfront)
            if type(amount) is not int or not low <= amount <= high:
                fail(f"پیش‌پرداخت باید از {low:,} تا {high:,} تومان باشد.")
            # Allocate exact financed deposit proportionally, retaining each
            # direction's rate. Assign integer remainder in stable leg order.
            financed = amount - upfront
            shares = [financed * p // sum(principals) for p in principals]
            remainder = financed - sum(shares)
            for index in range(remainder): shares[index] += 1
            monthly = 0
            for principal, share, rate in zip(principals, shares, interests):
                n, d = (principal - share) * (10000 + rate * months), 10000 * months
                monthly += (2 * n + d) // (2 * d)
            result = dict(cash=cash, down_payment=amount, monthly_installment=monthly, total=amount + monthly * months, months=months, currency="IRT")
        else: fail("تنظیم مبلغ این خدمت نیازمند پیشنهاد کارشناس است.")
        if lead.service != "bus": result = quote(cash, amount, interest, months, upfront)
        if result["total"] > 9_000_000_000_000: fail("جمع مبلغ از سقف مجاز بیشتر است.")
        output.append({**plan, **{k: result[k] for k in ("down_payment", "monthly_installment", "total")}})
        # Preserve descriptive original selection; save the authoritative accepted
        # payment plan explicitly, and replace embedded settlements used by panels.
        snapshot["payment_plan"] = {**result, "deposit_amount": amount}
        if "settlement" in snapshot: snapshot["settlement"].update(result)
        if snapshot.get("tour", {}).get("settlement"): snapshot["tour"]["settlement"].update(result)
    return output, snapshots
