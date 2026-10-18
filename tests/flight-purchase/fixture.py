"""Only this disposable Compose fixture injects a bank double. Never imported by the app."""
import os
import sys
from datetime import date
from urllib.parse import urlsplit

sys.path.insert(0, "/app")
assert os.environ.get("PGDATABASE") == "ghestiroo_admin_test_flight_purchase"
assert os.environ.get("PGUSER") == "flight_test" and os.environ.get("PGHOST") == "db"
assert os.environ.get("ADMIN_DATA_DIR") == "/tmp/flight-purchase-files"

from fastapi import HTTPException
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select
from services.admin.initialize import initialize
from services.admin.db import SessionLocal, engine
from services.admin.models import Case, Catalog, GatewayAttempt, Guarantee, Installment, Payment, Policy, Staff, WebsiteUser
from services.admin.security import passwords
from services.admin import gateway
from services.admin.flight_rules import validate_flight

assert engine.url.database == "ghestiroo_admin_test_flight_purchase"
test_origin = os.environ.get("FLIGHT_TEST_ORIGIN", "http://127.0.0.1:3156")
assert urlsplit(test_origin).scheme == "http" and urlsplit(test_origin).port == 3156
initialize()
customer_id = "11111111-1111-4111-8111-111111111111"
other_id = "22222222-2222-4222-8222-222222222222"
profile = dict(address="تهران، نشانی آزمایشی", postalCode="0123456789", birthDate="1375/06/15", gender="male", nationalId="0012345679")
with SessionLocal.begin() as db:
    assert db.scalar(select(func.count()).select_from(WebsiteUser)) == 0, "Recreate the disposable stack before rerunning"
    for identifier, email, phone in [(customer_id, "flight@example.test", "09111110001"), (other_id, "other@example.test", "09111110002")]:
        db.add(WebsiteUser(id=identifier, email=email, phone=phone, name="مسافر آزمایشی", first_name="مسافر", last_name="آزمایشی",
                          password_hash=passwords.hash("Customer-flow-test-4689"), profile_data=profile))
    db.add(Staff(username="flowreviewer", name="بازبین آزمایشی", role="reviewer", password_hash=passwords.hash("Reviewer-flow-test-4689")))
    for policy in db.scalars(select(Policy)):
        policy.original_required = True
        policy.terms = "شرایط صرفاً آزمایشی: پیش‌پرداخت، تطبیق صیاد و دریافت اصل چک؛ بدون تراکنش واقعی."
    carrier = Catalog(id="e"*32, kind="airlines", title="هواپیمایی آزمایشی", status="published", details={"transport": "flight"})
    db.add(carrier)
    for identifier, scope, currency, destination, airport in [("a"*32, "domestic", "IRT", "کیش", "KIH"), ("b"*32, "international", "USD", "استانبول", "IST")]:
        details = dict(scope=scope, transport="flight", origin="تهران", destination_text=destination, origin_airport="THR" if scope=="domestic" else "IKA",
            destination_airport=airport, departure="2030-01-10", time="08:30", arrival_date="2030-01-10", arrival="10:00",
            airline=carrier.id, flight_number="TEST101", trip_type="one-way", capacity=9, availability="available", cash_price=10_000_000 if scope=="domestic" else 600,
            deposit_percent=30, monthly_interest_percent=6, duration_minutes=90, luggage=25, price_valid_until="2030-01-09")
        values = {"status": "published", "currency": currency}
        validate_flight(details, values)
        db.add(Catalog(id=identifier, kind="tickets", title="پرواز آزمایشی تهران به "+destination, status="published", currency=currency, price=values["price"], details=details))


class FixtureBank:
    name, available = "isolated-browser-test-bank", True

    def __init__(self):
        self.orders = {}

    async def create(self, *, merchant_order_id, amount, currency):
        self.orders[merchant_order_id] = dict(amount=amount, currency=currency, paid=False)
        return gateway.PaymentSession("test-authority-"+merchant_order_id, "https://payments.example.test/pay/"+merchant_order_id)

    def allows_redirect(self, url):
        parsed = urlsplit(url)
        return parsed.scheme=="https" and parsed.netloc=="payments.example.test" and parsed.path.startswith("/pay/")

    async def verify(self, *, merchant_order_id, authority):
        order = self.orders[merchant_order_id]
        return gateway.Verification(order["paid"], merchant_order_id, authority, order["amount"], order["currency"], "test-reference-"+merchant_order_id)


bank = FixtureBank()
if os.getenv("ADMIN_DEMO_PAYMENTS") != "true":
    gateway.get_provider = lambda: bank
from services.admin.app import app


@app.get("/__test/bank/{attempt_id}/{outcome}")
async def fixture_bank_return(attempt_id: str, outcome: str):
    if outcome not in {"paid", "failed"} or attempt_id not in bank.orders:
        raise HTTPException(404)
    bank.orders[attempt_id]["paid"] = outcome == "paid"
    with SessionLocal.begin() as db:
        attempt = db.get(GatewayAttempt, attempt_id)
        result = await gateway.verify_attempt(db, attempt_id, attempt.authority)
    # The return target is fixed to the isolated test stack; browser amount/status never verifies a real payment.
    return RedirectResponse(test_origin+"/dashboard?section=unpaid#case-"+result["case_id"], status_code=303)


@app.get("/__test/state/{case_id}")
def fixture_state(case_id: str):
    with SessionLocal() as db:
        case = db.get(Case, case_id)
        if not case: raise HTTPException(404)
        rows = list(db.scalars(select(Installment).where(Installment.case_id==case_id).order_by(Installment.number)))
        checks = list(db.scalars(select(Guarantee).where(Guarantee.case_id==case_id).order_by(Guarantee.revision)))
        return dict(case_id=case.id, state=case.state, months=case.months, total=case.total, down_payment=case.down_payment,
                    guarantee_amount=case.guarantee_amount, activated=bool(case.activated_at), first_due=str(case.first_due),
                    today=date.today().isoformat(), cases=db.scalar(select(func.count()).select_from(Case)),
                    payments=db.scalar(select(func.count()).select_from(Payment).where(Payment.case_id==case_id)),
                    verified_attempts=db.scalar(select(func.count()).select_from(GatewayAttempt).where(GatewayAttempt.case_id==case_id, GatewayAttempt.status=="verified")),
                    installments=[dict(number=row.number, amount=row.amount, paid=row.paid, due=str(row.due)) for row in rows],
                    guarantees=[dict(id=g.id, revision=g.revision, status=g.status) for g in checks])


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8040, log_level="warning")
