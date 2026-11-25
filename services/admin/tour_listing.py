"""Choose a real, eligible double-occupancy package for tour starting prices."""
from decimal import Decimal
from .exchange import conversion, exact_rate


def dated_starting_price(db, config):
    candidates = [category["components"] for hotel in config["hotels"]
                  for category in hotel["categories"] if category["group"] == "double" and category["components"]]
    if not candidates:
        return []
    totals = [{part["currency"]: Decimal(part["amount"]) for part in candidate} for candidate in candidates]
    currencies = set().union(*(total.keys() for total in totals))
    # A component-wise minimum needs no conversion (e.g. EUR 400 + a fixed flight).
    minima = {currency: min(total.get(currency, Decimal(0)) for total in totals) for currency in currencies}
    for candidate, total in zip(candidates, totals):
        if all(total.get(currency, Decimal(0)) == minima[currency] for currency in currencies):
            return candidate
    # Compare different currencies using only the panel's active settlement rates.
    # Never invent a "cheapest" price if the missing exchange rates prevent comparison.
    active = {currency: exact_rate(fx) for currency in currencies
              if (fx := conversion(db, currency)) is not None}
    if any(not active.get(currency) for currency in currencies):
        return []
    index = min(range(len(candidates)), key=lambda i: sum(amount * active[currency] for currency, amount in totals[i].items()))
    return candidates[index]
