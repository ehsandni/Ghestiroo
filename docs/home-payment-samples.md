# Home payment examples

These illustrative figures were requested by the product owner on 2026-10-01 to demonstrate the home card layout. They are not inventory, quotes or a financing offer. Cards visibly say «قیمت کل نمونه» and «مبالغ نمونهٔ طراحی».

| Card | Example total (toman) | Advance (toman) | Each of 12 monthly payments (toman) |
| --- | ---: | ---: | ---: |
| Antalya tour | 80,000,000 | 20,000,000 | 5,000,000 |
| Istanbul tour | 58,800,000 | 10,800,000 | 4,000,000 |
| Kish tour | 24,000,000 | 6,000,000 | 1,500,000 |
| Marmara Vista Hotel | 18,900,000 | 4,500,000 | 1,200,000 |
| Lagoon Palm Resort | 26,400,000 | 7,200,000 | 1,600,000 |
| Central Avenue Suites | 21,800,000 | 5,000,000 | 1,400,000 |

The displayed total is calculated as advance + monthly × 12. No financing fee is modeled or inferred. Entries without an example show «پس از استعلام». The existing installment calculator and tour-detail payment conditions retain their current behavior.

## Public reference crawl

`references/nystkt-snapshot.json` records the public homepage and five relevant detail pages. Reproduce with `python docs/references/scrape-nystkt.py` from the repository root. The scraper checks robots rules and retrieves only text facts; it downloads no photos.

The checked [Antalya page](https://nystkt.ir/tours/tour-1785581752178-ps7pjz) displayed a starting price of 80,000,000 toman. The checked tours publish 50% initial cash and 5% monthly profit on the remaining cheque payments. None publishes a 12-month amount. The example advance/monthly figures above are independent layout fixtures, not scraped provider terms.
