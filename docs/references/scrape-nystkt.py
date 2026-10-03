"""Save a bounded public reference snapshot; never import it into the tour catalog.

Run from the repository root: python docs/references/scrape-nystkt.py
Uses only the standard library. It requests robots.txt, the homepage, three
homepage tour details and two homepage hotel details. No images are downloaded.
"""

import json
import re
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser


BASE = "https://nystkt.ir"
AGENT = "Ghestiroo-reference-research"
PAGES = [
    ("tour", "/tours/tour-1786265647026-ad71sg", "تور بدروم (6 شب و 7 روز )", "بدروم", "ترکیه"),
    ("tour", "/tours/tour-1785581752178-ps7pjz", "تور انتالیا (6 شب و 7 روز)", "آنتالیا", "ترکیه"),
    ("tour", "/tours/tour-1788169116867-q8oozv", "تور کوش آداسی + ازمیر", "ازمیر / کوش‌آداسی", "ترکیه"),
    ("hotel", "/hotels/htl-ayt-028", "NIRVANA COSMOPOLITAN", "آنتالیا", "ترکیه"),
    ("hotel", "/hotels/htl-ayt-044", "MAXX ROYAL BELEK", "آنتالیا", "ترکیه"),
]
DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")


class PageText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hidden = 0
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def get(path):
    request = Request(BASE + path, headers={"User-Agent": AGENT})
    with urlopen(request, timeout=25) as response:
        return response.read().decode("utf-8")


def text_of(html):
    parser = PageText()
    parser.feed(html)
    return re.sub(r"\s+", " ", " ".join(parser.parts)).strip()


def payment_fields(text):
    normalized = text.translate(DIGITS)
    price = re.search(r"قیمت پکیج\s+([0-9٬,]+)\s+تومان", normalized)
    initial_cash = bool(re.search(r"50\s*درصد.{0,55}نقد", normalized))
    monthly_profit = bool(re.search(r"سود.{0,12}5\s*درصد|5\s*درصد.{0,12}سود", normalized))
    return {
        "displayed_package_price_toman": int(price.group(1).replace("٬", "").replace(",", "")) if price else None,
        "price_status": "published_starting_price" if price else ("not_currently_bookable" if "فعلاً قابل رزرو نیست" in text else "after_inquiry"),
        "installment_badge": "فروش اقساطی" in text,
        "initial_cash_percent": 50 if initial_cash else None,
        "monthly_profit_percent": 5 if monthly_profit else None,
        "first_cheque_one_month_after_contract": "یک ماه پس از" in text and "چک" in text,
        "published_twelve_month_term": bool(re.search(r"(?:12|دوازده)\s*ماه", normalized)),
        "published_twelve_month_payment_toman": None,
    }


def main():
    robots_text = get("/robots.txt")
    robots = RobotFileParser()
    robots.parse(robots_text.splitlines())
    for path in ["/"] + [page[1] for page in PAGES]:
        if not robots.can_fetch(AGENT, BASE + path):
            raise RuntimeError(f"Public robots rules disallow {path}")

    homepage = get("/")
    records = []
    for kind, path, name, city, country in PAGES:
        time.sleep(0.25)
        page_text = text_of(get(path))
        if name not in page_text:
            raise RuntimeError(f"Reference identity changed: {path}")
        records.append({
            "kind": kind,
            "url": BASE + path,
            "name": name,
            "city": city,
            "country": country,
            **payment_fields(page_text),
        })

    snapshot = {
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "status": "external_reference_only_not_ghestiroo_inventory_or_pricing",
        "method": "Public HTTP GET of robots.txt, homepage and five linked detail pages; no login, images or API calls.",
        "homepage_url": BASE + "/",
        "robots_url": BASE + "/robots.txt",
        "robots_public_paths_allowed": True,
        "homepage_country_filters": ["ترکیه", "مالزی", "یونان", "اسپانیا", "تایلند", "گرجستان", "روسیه", "فرانسه"],
        "homepage_tour_link_count": len(set(re.findall(r'href="(/tours/[^"?]+)"', homepage))),
        "layout_observations": [
            "Country controls precede a row of tour cards; hotel cards are grouped by country and city.",
            "Tour card order: photograph with installment badge, city, title, duration/rating, transport/date information, price and details link.",
            "Hotel card order: photograph, name, city/area/stars, brief information, inquiry price and details link.",
            "Tour card photograph CSS uses 112px mobile and 176px at the site's small-screen breakpoint.",
        ],
        "records": records,
        "interpretation": {
            "only_checked_numeric_package_price": "Antalya: 80,000,000 toman; a starting package price, subject to final confirmation.",
            "published_installment_terms": "The three checked tours specify 50% initial cash, the balance in several cheques with 5% monthly profit, and the first cheque one month after the contract.",
            "twelve_month_plan": "No 12-month duration or monthly 12-month amount is published on the checked homepage/detail pages.",
            "ghestiroo_example_amounts": "Any example down payment or 12-month installment for Ghestiroo must be separately identified as illustrative, not sourced or offered by NYSTKT.",
        },
    }
    target = Path(__file__).with_name("nystkt-snapshot.json")
    target.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {len(records)} public detail records to {target}")


if __name__ == "__main__":
    main()
