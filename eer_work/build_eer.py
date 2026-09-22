from __future__ import annotations

from dataclasses import dataclass
from html import escape
from pathlib import Path


ROOT = Path(r"C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo")
OUT_SVG = ROOT / "EER_قسطی_روو.svg"
OUT_NOTES = ROOT / "EER_قسطی_روو_قیود.md"

CANVAS_W = 9200
CANVAS_H = 5780
BOX_W = 420
HEADER_H = 64
ROW_H = 31


@dataclass(frozen=True)
class Entity:
    name: str
    fa: str
    group: str
    kind: str
    attrs: tuple[tuple[str, str, str], ...]


@dataclass(frozen=True)
class Specialization:
    parent: str
    children: tuple[str, ...]
    circle: tuple[int, int]
    completeness: str
    constraint: str
    discriminator: str


@dataclass(frozen=True)
class Relation:
    source: str
    target: str
    label: str
    card: str
    identifying: bool = False
    source_port: str = "right"
    target_port: str = "left"
    via: tuple[tuple[int, int], ...] = ()
    label_at: tuple[int, int] | None = None


GROUPS = {
    "identity": {"title": "هویت و نقش ها", "subtitle": "Identity and actors", "x": 80, "y": 180, "w": 1600, "h": 1540, "color": "#2563EB", "fill": "#EFF6FF"},
    "catalog": {"title": "محصول و تامین کننده", "subtitle": "Travel product specialization", "x": 1730, "y": 180, "w": 4050, "h": 1540, "color": "#0F766E", "fill": "#F0FDFA"},
    "order": {"title": "سفارش و اجرای سفر", "subtitle": "Order, traveler, booking and inquiry", "x": 80, "y": 1790, "w": 4000, "h": 3460, "color": "#4338CA", "fill": "#EEF2FF"},
    "finance": {"title": "طرح پرداخت، اقساط و بررسی چک", "subtitle": "Payment plan, obligations, review and issuance", "x": 4160, "y": 1790, "w": 4080, "h": 3460, "color": "#B45309", "fill": "#FFFBEB"},
    "governance": {"title": "حسابرسی و قیود", "subtitle": "Audit and integrity rules", "x": 8320, "y": 180, "w": 800, "h": 5070, "color": "#7C3AED", "fill": "#F5F3FF"},
}


ENTITIES = {
    "ACTOR": Entity("ACTOR", "کنشگر", "identity", "supertype", (("PK", "actor_id", "uuid"), ("", "actor_kind", "enum"), ("", "status", "enum"))),
    "USER_ACCOUNT": Entity("USER_ACCOUNT", "حساب انسانی", "identity", "subtype", (("PK FK", "actor_id", "uuid"), ("UK", "email", "string"), ("UK", "mobile", "string"), ("", "full_name", "string"))),
    "SYSTEM_ACTOR": Entity("SYSTEM_ACTOR", "کنشگر سیستمی", "identity", "subtype", (("PK FK", "actor_id", "uuid"), ("UK", "code", "string"), ("", "actor_type", "enum"))),
    "CUSTOMER_PROFILE": Entity("CUSTOMER_PROFILE", "پروفایل مشتری", "identity", "subtype", (("PK FK", "actor_id", "uuid"), ("UK", "customer_no", "string"), ("", "status", "enum"))),
    "STAFF_PROFILE": Entity("STAFF_PROFILE", "پروفایل کارمند", "identity", "subtype", (("PK FK", "actor_id", "uuid"), ("UK", "employee_no", "string"), ("", "department", "string"))),
    "ROLE": Entity("ROLE", "نقش", "identity", "regular", (("PK", "role_id", "uuid"), ("UK", "code", "string"), ("", "title", "string"))),
    "USER_ROLE": Entity("USER_ROLE", "تخصیص نقش", "identity", "associative", (("PK FK", "actor_id", "uuid"), ("PK FK", "role_id", "uuid"), ("FK", "assigned_by", "uuid"), ("", "assigned_at", "datetime"))),

    "TRAVEL_PRODUCT": Entity("TRAVEL_PRODUCT", "محصول سفر", "catalog", "supertype", (("PK", "product_id", "uuid"), ("", "product_family", "enum"), ("", "title", "string"), ("", "installment_enabled", "bool"))),
    "TRANSPORT_PRODUCT": Entity("TRANSPORT_PRODUCT", "حمل و نقل", "catalog", "subtype", (("PK FK", "product_id", "uuid"), ("", "transport_mode", "enum"), ("", "origin", "string"), ("", "destination", "string"))),
    "HOTEL_PRODUCT": Entity("HOTEL_PRODUCT", "هتل", "catalog", "subtype", (("PK FK", "product_id", "uuid"), ("", "hotel_ref", "string"), ("", "city", "string"), ("", "star_rating", "decimal"))),
    "TOUR_PRODUCT": Entity("TOUR_PRODUCT", "تور", "catalog", "subtype", (("PK FK", "product_id", "uuid"), ("", "destination", "string"), ("", "start_date", "date"), ("", "end_date", "date"))),
    "FLIGHT_PRODUCT": Entity("FLIGHT_PRODUCT", "پرواز", "catalog", "subtype", (("PK FK", "product_id", "uuid"), ("", "carrier_ref", "string"), ("", "flight_no", "string"))),
    "TRAIN_PRODUCT": Entity("TRAIN_PRODUCT", "قطار", "catalog", "subtype", (("PK FK", "product_id", "uuid"), ("", "operator_ref", "string"), ("", "train_no", "string"))),
    "BUS_PRODUCT": Entity("BUS_PRODUCT", "اتوبوس", "catalog", "subtype", (("PK FK", "product_id", "uuid"), ("", "operator_ref", "string"), ("", "service_class", "string"))),
    "SUPPLIER": Entity("SUPPLIER", "تامین کننده", "catalog", "regular", (("PK", "supplier_id", "uuid"), ("", "name", "string"), ("", "provider_type", "enum"), ("", "status", "enum"))),
    "PRODUCT_OFFER": Entity("PRODUCT_OFFER", "پیشنهاد قابل رزرو", "catalog", "associative", (("PK", "offer_id", "uuid"), ("FK", "product_id", "uuid"), ("FK", "supplier_id", "uuid"), ("UK", "external_offer_id", "string"), ("", "price_minor", "bigint"), ("", "currency", "string"), ("", "expires_at", "datetime"))),

    "CUSTOMER_ORDER": Entity("CUSTOMER_ORDER", "سفارش مشتری", "order", "regular", (("PK", "order_id", "uuid"), ("FK", "customer_actor_id", "uuid"), ("UK", "order_number", "string"), ("", "total_minor", "bigint"), ("", "currency", "string"), ("", "status", "enum"))),
    "ORDER_ITEM": Entity("ORDER_ITEM", "ردیف سفارش", "order", "weak", (("PK FK", "order_id", "uuid"), ("PK", "line_no", "int"), ("FK", "offer_id", "uuid"), ("", "title_snapshot", "string"), ("", "quantity", "int"), ("", "unit_price_minor", "bigint"))),
    "ORDER_TRAVELER": Entity("ORDER_TRAVELER", "مسافر سفارش", "order", "weak", (("PK FK", "order_id", "uuid"), ("PK", "traveler_no", "int"), ("", "full_name", "string"), ("", "birth_date", "date"), ("", "identity_ref", "string"))),
    "ORDER_ITEM_TRAVELER": Entity("ORDER_ITEM_TRAVELER", "تخصیص مسافر", "order", "associative", (("PK FK", "order_id", "uuid"), ("PK FK", "line_no", "int"), ("PK FK", "traveler_no", "int"), ("", "fare_snapshot", "json"))),
    "BOOKING": Entity("BOOKING", "رزرو تامین کننده", "order", "regular", (("PK", "booking_id", "uuid"), ("FK", "order_id", "uuid"), ("FK", "line_no", "int"), ("FK", "supplier_id", "uuid"), ("UK", "external_booking_id", "string"), ("", "status", "enum"), ("", "confirmed_at", "datetime"))),
    "ISSUED_DOCUMENT": Entity("ISSUED_DOCUMENT", "سند سفر صادرشده", "order", "weak", (("PK FK", "booking_id", "uuid"), ("PK", "document_no", "int"), ("", "document_type", "enum"), ("FK", "file_id", "uuid"), ("", "status", "enum"), ("", "issued_at", "datetime"))),
    "INQUIRY_CASE": Entity("INQUIRY_CASE", "پرونده استعلام", "order", "regular", (("PK", "inquiry_id", "uuid"), ("FK", "order_id", "uuid"), ("FK", "line_no", "int"), ("FK", "assigned_staff_id", "uuid"), ("", "quoted_minor", "bigint"), ("", "status", "enum"))),

    "PAYMENT_PLAN": Entity("PAYMENT_PLAN", "طرح پرداخت", "finance", "supertype", (("PK", "payment_plan_id", "uuid"), ("FK UK", "order_id", "uuid"), ("", "plan_type", "enum"), ("", "status", "enum"))),
    "CASH_PAYMENT_PLAN": Entity("CASH_PAYMENT_PLAN", "طرح نقدی", "finance", "subtype", (("PK FK", "payment_plan_id", "uuid"), ("", "required_minor", "bigint"), ("", "expires_at", "datetime"))),
    "INSTALLMENT_PLAN": Entity("INSTALLMENT_PLAN", "طرح اقساط", "finance", "subtype", (("PK FK", "payment_plan_id", "uuid"), ("FK", "policy_id", "uuid"), ("", "financing_mode", "enum"), ("", "term_months", "int"), ("", "financed_minor", "bigint"), ("", "fee_minor", "bigint"), ("", "commitment_minor", "bigint"), ("", "financial_snapshot", "json"))),
    "FULL_INSTALLMENT_PLAN": Entity("FULL_INSTALLMENT_PLAN", "تمام اقساطی", "finance", "subtype", (("PK FK", "payment_plan_id", "uuid"), ("", "down_payment_minor", "zero"), ("", "approval_basis", "enum"))),
    "HYBRID_INSTALLMENT_PLAN": Entity("HYBRID_INSTALLMENT_PLAN", "نقد و اقساط", "finance", "subtype", (("PK FK", "payment_plan_id", "uuid"), ("", "down_payment_minor", "bigint"), ("", "approval_basis", "enum"))),
    "INSTALLMENT_POLICY": Entity("INSTALLMENT_POLICY", "سیاست اقساط", "finance", "regular", (("PK", "policy_id", "uuid"), ("UK", "version", "int"), ("", "monthly_fee_rate", "decimal"), ("", "rounding_rule", "string"), ("", "effective_from", "datetime"), ("", "status", "enum"))),
    "POLICY_TERM": Entity("POLICY_TERM", "مدت مجاز سیاست", "finance", "weak", (("PK FK", "policy_id", "uuid"), ("PK", "term_months", "int"), ("", "min_down_payment", "bigint"), ("", "max_financed_minor", "bigint"))),
    "PAYABLE_OBLIGATION": Entity("PAYABLE_OBLIGATION", "تعهد قابل پرداخت", "finance", "supertype", (("PK", "payable_id", "uuid"), ("", "obligation_type", "enum"), ("", "amount_minor", "bigint"), ("", "due_at", "datetime"), ("", "status", "enum"))),
    "CASH_BALANCE": Entity("CASH_BALANCE", "مانده نقدی سفارش", "finance", "subtype", (("PK FK", "payable_id", "uuid"), ("FK UK", "payment_plan_id", "uuid"), ("", "settled_at", "datetime"))),
    "DOWN_PAYMENT": Entity("DOWN_PAYMENT", "پیش پرداخت", "finance", "subtype", (("PK FK", "payable_id", "uuid"), ("FK UK", "payment_plan_id", "uuid"), ("", "paid_minor", "bigint"), ("", "paid_at", "datetime"))),
    "INSTALLMENT": Entity("INSTALLMENT", "قسط", "finance", "subtype", (("PK FK", "payable_id", "uuid"), ("FK", "payment_plan_id", "uuid"), ("", "installment_no", "int"), ("", "paid_minor", "bigint"), ("", "paid_at", "datetime"))),
    "PAYMENT_INTENT": Entity("PAYMENT_INTENT", "دستور پرداخت", "finance", "regular", (("PK", "payment_intent_id", "uuid"), ("FK", "payable_id", "uuid"), ("UK", "idempotency_key", "string"), ("", "amount_minor", "bigint"), ("", "status", "enum"))),
    "PAYMENT_TRANSACTION": Entity("PAYMENT_TRANSACTION", "تلاش درگاه", "finance", "weak", (("PK FK", "payment_intent_id", "uuid"), ("PK", "attempt_no", "int"), ("", "gateway", "string"), ("UK", "gateway_ref", "string"), ("", "amount_minor", "bigint"), ("", "status", "enum"), ("", "confirmed_at", "datetime"))),
    "CHEQUE_GUARANTEE": Entity("CHEQUE_GUARANTEE", "چک تضمین", "finance", "weak", (("PK FK", "payment_plan_id", "uuid"), ("PK", "sequence_no", "int"), ("", "sayad_ref", "string"), ("", "bank", "string"), ("", "amount_minor", "bigint"), ("", "due_date", "date"), ("", "status", "enum"))),
    "FILE_OBJECT": Entity("FILE_OBJECT", "فایل امن", "finance", "regular", (("PK", "file_id", "uuid"), ("UK", "storage_key", "string"), ("", "mime_type", "string"), ("", "checksum", "string"), ("", "retention_until", "datetime"))),
    "CHEQUE_DOCUMENT": Entity("CHEQUE_DOCUMENT", "نسخه مدرک چک", "finance", "weak", (("PK FK", "payment_plan_id", "uuid"), ("PK FK", "sequence_no", "int"), ("PK", "version_no", "int"), ("FK", "file_id", "uuid"), ("FK", "uploaded_by", "uuid"), ("", "status", "enum"), ("", "uploaded_at", "datetime"))),
    "REVIEW_CASE": Entity("REVIEW_CASE", "دور بررسی", "finance", "weak", (("PK FK", "payment_plan_id", "uuid"), ("PK", "round_no", "int"), ("", "status", "enum"), ("", "opened_at", "datetime"), ("", "closed_at", "datetime"))),
    "REVIEW_CASE_DOCUMENT": Entity("REVIEW_CASE_DOCUMENT", "شواهد بررسی", "finance", "associative", (("PK FK", "payment_plan_id", "uuid"), ("PK FK", "round_no", "int"), ("PK FK", "sequence_no", "int"), ("PK FK", "version_no", "int"))),
    "REVIEW_DECISION": Entity("REVIEW_DECISION", "تصمیم نهایی بررسی", "finance", "regular", (("PK", "decision_id", "uuid"), ("FK", "payment_plan_id", "uuid"), ("FK", "round_no", "int"), ("FK", "reviewer_actor_id", "uuid"), ("", "decision_type", "enum"), ("", "public_reason", "string"), ("", "decided_at", "datetime"))),
    "ISSUANCE_AUTHORIZATION": Entity("ISSUANCE_AUTHORIZATION", "مجوز صدور", "finance", "regular", (("PK", "authorization_id", "uuid"), ("FK UK", "order_id", "uuid"), ("FK", "payment_plan_id", "uuid"), ("FK", "review_decision_id", "uuid"), ("FK", "settlement_intent_id", "uuid"), ("FK", "settlement_attempt_no", "int"), ("UK", "idempotency_key", "string"), ("", "gate_snapshot", "json"), ("", "authorized_at", "datetime"))),

    "AUDIT_EVENT": Entity("AUDIT_EVENT", "رخداد حسابرسی", "governance", "regular", (("PK", "audit_event_id", "uuid"), ("FK", "actor_id", "uuid"), ("FK", "order_id", "uuid"), ("FK", "payment_plan_id", "uuid"), ("", "action", "string"), ("", "result", "string"), ("", "occurred_at", "datetime"))),
}


POSITIONS = {
    "ACTOR": (600, 300), "USER_ACCOUNT": (260, 760), "SYSTEM_ACTOR": (940, 760),
    "CUSTOMER_PROFILE": (100, 1260), "STAFF_PROFILE": (620, 1260), "ROLE": (1120, 1120), "USER_ROLE": (1120, 1370),
    "TRAVEL_PRODUCT": (3400, 280), "TRANSPORT_PRODUCT": (2600, 800), "HOTEL_PRODUCT": (3400, 800), "TOUR_PRODUCT": (4200, 800),
    "FLIGHT_PRODUCT": (2080, 1260), "TRAIN_PRODUCT": (2600, 1260), "BUS_PRODUCT": (3120, 1260), "SUPPLIER": (3900, 1260), "PRODUCT_OFFER": (4440, 1200),
    "CUSTOMER_ORDER": (1350, 1930), "ORDER_ITEM": (250, 2520), "ORDER_TRAVELER": (800, 2520), "ORDER_ITEM_TRAVELER": (1350, 2520),
    "BOOKING": (2150, 2520), "ISSUED_DOCUMENT": (2700, 2520), "INQUIRY_CASE": (3250, 2520),
    "PAYMENT_PLAN": (5250, 1900), "CASH_PAYMENT_PLAN": (4600, 2420), "INSTALLMENT_PLAN": (5750, 2400),
    "FULL_INSTALLMENT_PLAN": (5400, 3020), "HYBRID_INSTALLMENT_PLAN": (5950, 3020), "INSTALLMENT_POLICY": (6650, 2400), "POLICY_TERM": (7200, 2400),
    "CHEQUE_GUARANTEE": (6650, 3010), "REVIEW_CASE": (7200, 3010), "PAYABLE_OBLIGATION": (4950, 3520),
    "CASH_BALANCE": (4300, 4020), "DOWN_PAYMENT": (4900, 4020), "INSTALLMENT": (5500, 4020),
    "PAYMENT_INTENT": (6100, 3520), "PAYMENT_TRANSACTION": (6650, 3520),
    "FILE_OBJECT": (4300, 4700), "CHEQUE_DOCUMENT": (4850, 4700), "REVIEW_CASE_DOCUMENT": (5400, 4700),
    "REVIEW_DECISION": (5950, 4700), "ISSUANCE_AUTHORIZATION": (6500, 4700),
    "AUDIT_EVENT": (8510, 360),
}


SPECIALIZATIONS = (
    Specialization("ACTOR", ("USER_ACCOUNT", "SYSTEM_ACTOR"), (810, 650), "total", "d", "actor_kind"),
    Specialization("USER_ACCOUNT", ("CUSTOMER_PROFILE", "STAFF_PROFILE"), (470, 1130), "total", "o", "account_profile"),
    Specialization("TRAVEL_PRODUCT", ("TRANSPORT_PRODUCT", "HOTEL_PRODUCT", "TOUR_PRODUCT"), (3610, 650), "total", "d", "product_family"),
    Specialization("TRANSPORT_PRODUCT", ("FLIGHT_PRODUCT", "TRAIN_PRODUCT", "BUS_PRODUCT"), (2810, 1130), "total", "d", "transport_mode"),
    Specialization("PAYMENT_PLAN", ("CASH_PAYMENT_PLAN", "INSTALLMENT_PLAN"), (5460, 2280), "total", "d", "plan_type"),
    Specialization("INSTALLMENT_PLAN", ("FULL_INSTALLMENT_PLAN", "HYBRID_INSTALLMENT_PLAN"), (5960, 2890), "total", "d", "financing_mode"),
    Specialization("PAYABLE_OBLIGATION", ("CASH_BALANCE", "DOWN_PAYMENT", "INSTALLMENT"), (5160, 3880), "total", "d", "obligation_type"),
)


RELATIONS = (
    Relation("USER_ACCOUNT", "USER_ROLE", "assigned", "1 : 0..*", True, "right", "left", ((1080, 865), (1080, 1460)), (1080, 1190)),
    Relation("ROLE", "USER_ROLE", "contains", "1 : 0..*", True, "bottom", "top", (), (1330, 1340)),
    Relation("SUPPLIER", "PRODUCT_OFFER", "publishes", "1 : 0..*", False, "right", "left", (), (4370, 1420)),
    Relation("TRAVEL_PRODUCT", "PRODUCT_OFFER", "offered as", "1 : 0..*", False, "right", "top", ((4350, 405), (4650, 405), (4650, 1170)), (4520, 405)),
    Relation("USER_ACCOUNT", "CUSTOMER_ORDER", "places", "0..1 : 0..*", False, "left", "left", ((40, 865), (40, 2070)), (250, 2070)),
    Relation("CUSTOMER_ORDER", "ORDER_ITEM", "contains", "1 : 1..*", True, "bottom", "top", ((1560, 2380), (460, 2380)), (1050, 2380)),
    Relation("CUSTOMER_ORDER", "ORDER_TRAVELER", "names", "1 : 1..*", True, "bottom", "top", ((1560, 2415), (1010, 2415)), (1270, 2415)),
    Relation("ORDER_ITEM", "ORDER_ITEM_TRAVELER", "covered by", "1 : 0..*", True, "right", "left", (), (1080, 2670)),
    Relation("ORDER_TRAVELER", "ORDER_ITEM_TRAVELER", "assigned", "1 : 0..*", True, "right", "left", (), (1320, 2760)),
    Relation("ORDER_ITEM", "BOOKING", "fulfilled by", "1 : 0..*", False, "bottom", "bottom", ((460, 3280), (2360, 3280)), (1450, 3280)),
    Relation("ORDER_ITEM", "INQUIRY_CASE", "quoted through", "1 : 0..*", False, "bottom", "bottom", ((460, 3340), (3460, 3340)), (2850, 3340)),
    Relation("INQUIRY_CASE", "BOOKING", "may produce", "0..1 : 0..1", False, "left", "right", ((3150, 2810), (3150, 3160), (2640, 3160)), (2890, 3160)),
    Relation("BOOKING", "ISSUED_DOCUMENT", "issues", "1 : 0..*", True, "right", "left", (), (2670, 2700)),
    Relation("PRODUCT_OFFER", "ORDER_ITEM", "snapshotted in", "0..1 : 0..*", False, "bottom", "top", ((4650, 1760), (460, 1760)), (2550, 1760)),
    Relation("CUSTOMER_ORDER", "PAYMENT_PLAN", "selects", "1 : 0..1", True, "right", "left", ((4000, 2070), (4000, 2020)), (4000, 2020)),
    Relation("INSTALLMENT_POLICY", "INSTALLMENT_PLAN", "governs", "1 : 0..*", False, "left", "right", (), (6430, 2530)),
    Relation("INSTALLMENT_POLICY", "POLICY_TERM", "allows", "1 : 1..*", True, "right", "left", (), (7160, 2510)),
    Relation("CASH_PAYMENT_PLAN", "CASH_BALANCE", "creates", "1 : 1", True, "bottom", "top", ((4810, 3380), (4510, 3380)), (4660, 3380)),
    Relation("HYBRID_INSTALLMENT_PLAN", "DOWN_PAYMENT", "requires", "1 : 1", True, "bottom", "top", ((6160, 3380), (5110, 3380)), (5630, 3380)),
    Relation("INSTALLMENT_PLAN", "INSTALLMENT", "schedules", "1 : 1..*", True, "top", "top", ((5960, 2250), (8100, 2250), (8100, 3920), (5710, 3920)), (7740, 3920)),
    Relation("INSTALLMENT_PLAN", "CHEQUE_GUARANTEE", "secured by", "1 : 0..*", True, "right", "left", ((6400, 2540), (6400, 3130)), (6400, 2840)),
    Relation("INSTALLMENT_PLAN", "REVIEW_CASE", "reviewed in", "1 : 0..*", True, "right", "top", ((6500, 2540), (6500, 2900), (7410, 2900)), (6950, 2900)),
    Relation("PAYABLE_OBLIGATION", "PAYMENT_INTENT", "attempted by", "1 : 0..*", False, "right", "left", (), (5860, 3650)),
    Relation("PAYMENT_INTENT", "PAYMENT_TRANSACTION", "has attempts", "1 : 0..*", True, "right", "left", (), (6570, 3670)),
    Relation("CHEQUE_GUARANTEE", "CHEQUE_DOCUMENT", "evidenced by", "1 : 1..*", True, "bottom", "top", ((6860, 4510), (5060, 4510)), (5960, 4510)),
    Relation("FILE_OBJECT", "CHEQUE_DOCUMENT", "stores", "1 : 0..1", False, "right", "left", (), (4780, 4850)),
    Relation("CHEQUE_DOCUMENT", "REVIEW_CASE_DOCUMENT", "frozen in", "1 : 0..*", True, "right", "left", (), (5340, 4860)),
    Relation("REVIEW_CASE", "REVIEW_CASE_DOCUMENT", "uses evidence", "1 : 1..*", True, "bottom", "top", ((7410, 4510), (5610, 4510)), (6510, 4510)),
    Relation("REVIEW_CASE", "REVIEW_DECISION", "ends with", "1 : 0..1", True, "bottom", "top", ((7500, 4560), (6160, 4560)), (6830, 4560)),
    Relation("REVIEW_DECISION", "ISSUANCE_AUTHORIZATION", "permits", "0..1 : 0..1", False, "right", "left", (), (6440, 4870)),
    Relation("DOWN_PAYMENT", "ISSUANCE_AUTHORIZATION", "settlement gates", "0..1 : 0..1", False, "bottom", "top", ((5110, 4550), (6710, 4550)), (5900, 4550)),
    Relation("ISSUANCE_AUTHORIZATION", "BOOKING", "releases", "1 : 0..*", False, "bottom", "bottom", ((6710, 5180), (2360, 5180)), (4540, 5180)),
    Relation("ACTOR", "AUDIT_EVENT", "acts in", "0..1 : 0..*", False, "top", "top", ((810, 140), (8720, 140)), (4700, 140)),
    Relation("CUSTOMER_ORDER", "AUDIT_EVENT", "audited", "1 : 0..*", False, "bottom", "left", ((1560, 5230), (8260, 5230), (8260, 520)), (8260, 3000)),
    Relation("PAYMENT_PLAN", "AUDIT_EVENT", "audited", "0..1 : 0..*", False, "right", "left", ((8200, 2020), (8200, 590)), (8200, 1180)),
)


def entity_height(entity: Entity) -> int:
    return HEADER_H + len(entity.attrs) * ROW_H + 15


def port(name: str, side: str) -> tuple[float, float]:
    x, y = POSITIONS[name]
    h = entity_height(ENTITIES[name])
    if side == "left":
        return x, y + h / 2
    if side == "right":
        return x + BOX_W, y + h / 2
    if side == "top":
        return x + BOX_W / 2, y
    return x + BOX_W / 2, y + h


def path_data(points: list[tuple[float, float]]) -> str:
    return "M " + " L ".join(f"{x:.0f} {y:.0f}" for x, y in points)


def render_note(x: int, y: int, w: int, title: str, lines: tuple[str, ...], color: str) -> list[str]:
    h = 72 + len(lines) * 35
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="22" fill="#FFFFFF" stroke="{color}" stroke-width="2"/>']
    out.append(f'<text x="{x+w-24}" y="{y+40}" text-anchor="end" font-size="23" font-weight="800" fill="{color}">{escape(title)}</text>')
    for i, line in enumerate(lines):
        out.append(f'<text x="{x+w-24}" y="{y+78+i*35}" text-anchor="end" font-size="17" fill="#475569">{escape(line)}</text>')
    return out


def make_svg() -> str:
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{CANVAS_W}" height="{CANVAS_H}" viewBox="0 0 {CANVAS_W} {CANVAS_H}">',
        '<defs>',
        '<filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#0F172A" flood-opacity="0.10"/></filter>',
        '<marker id="dot" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5"><circle cx="5" cy="5" r="3" fill="#64748B"/></marker>',
        '<style><![CDATA[text{font-family:"Segoe UI","Tahoma","Arial",sans-serif;fill:#0F172A}.groupTitle{font-size:30px;font-weight:800}.groupSub{font-size:17px;fill:#64748B}.entity{font-size:22px;font-weight:800}.alias{font-size:16px}.attr{font-size:18px}.type{font-size:16px;fill:#64748B}.edge{font-size:16px;font-weight:700;fill:#334155}.legend{font-size:19px;fill:#475569}]]></style>',
        '</defs>',
        '<rect width="100%" height="100%" fill="#F8FAFC"/>',
        '<text x="4600" y="68" text-anchor="middle" direction="rtl" font-size="48" font-weight="900">نمودار موجودیت ارتباط توسعه یافته قسطی روو</text>',
        '<text x="4600" y="116" text-anchor="middle" font-size="22" fill="#64748B">Enhanced Entity-Relationship Model — transactional, installment and cheque-review core</text>',
    ]

    for group in GROUPS.values():
        out.append(f'<rect x="{group["x"]}" y="{group["y"]}" width="{group["w"]}" height="{group["h"]}" rx="30" fill="{group["fill"]}" stroke="{group["color"]}" stroke-width="3" stroke-dasharray="12 10"/>')
        out.append(f'<text x="{group["x"]+30}" y="{group["y"]+50}" class="groupTitle" fill="{group["color"]}">{escape(group["title"])}</text>')
        out.append(f'<text x="{group["x"]+30}" y="{group["y"]+80}" class="groupSub">{escape(group["subtitle"])}</text>')

    for rel in RELATIONS:
        points = [port(rel.source, rel.source_port), *rel.via, port(rel.target, rel.target_port)]
        dash = "" if rel.identifying else ' stroke-dasharray="11 8"'
        out.append(f'<path d="{path_data(points)}" fill="none" stroke="#64748B" stroke-width="3"{dash} marker-start="url(#dot)" marker-end="url(#dot)"/>')
        lx, ly = rel.label_at if rel.label_at else points[len(points)//2]
        label = f"{rel.card}  {rel.label}"
        lw = max(128, len(label) * 9)
        out.append(f'<rect x="{lx-lw/2:.0f}" y="{ly-22:.0f}" width="{lw}" height="29" rx="9" fill="#FFFFFF" fill-opacity="0.95" stroke="#E2E8F0"/>')
        out.append(f'<text x="{lx}" y="{ly-2}" text-anchor="middle" class="edge">{escape(label)}</text>')

    for spec in SPECIALIZATIONS:
        px, py = port(spec.parent, "bottom")
        cx, cy = spec.circle
        color = GROUPS[ENTITIES[spec.parent].group]["color"]
        if spec.completeness == "total":
            out.append(f'<path d="M {px-5:.0f} {py:.0f} L {cx-5} {cy-35}" stroke="{color}" stroke-width="3" fill="none"/>')
            out.append(f'<path d="M {px+5:.0f} {py:.0f} L {cx+5} {cy-35}" stroke="{color}" stroke-width="3" fill="none"/>')
        else:
            out.append(f'<path d="M {px:.0f} {py:.0f} L {cx} {cy-35}" stroke="{color}" stroke-width="3" fill="none"/>')
        out.append(f'<circle cx="{cx}" cy="{cy}" r="35" fill="#FFFFFF" stroke="{color}" stroke-width="4"/>')
        out.append(f'<text x="{cx}" y="{cy+10}" text-anchor="middle" font-size="30" font-weight="900" fill="{color}">{spec.constraint}</text>')
        child_centers = [(port(child, "top"), child) for child in spec.children]
        branch_y = cy + 66
        min_x = min(point[0] for point, _ in child_centers)
        max_x = max(point[0] for point, _ in child_centers)
        out.append(f'<path d="M {cx} {cy+35} L {cx} {branch_y} L {min_x:.0f} {branch_y} M {cx} {branch_y} L {max_x:.0f} {branch_y}" stroke="{color}" stroke-width="3" fill="none"/>')
        for (tx, ty), _ in child_centers:
            out.append(f'<path d="M {tx:.0f} {branch_y} L {tx:.0f} {ty:.0f}" stroke="{color}" stroke-width="3" fill="none"/>')
        completeness = "total" if spec.completeness == "total" else "partial"
        semantics = "disjoint" if spec.constraint == "d" else "overlapping"
        text = f"{{{completeness}, {semantics}}}  {spec.discriminator}"
        tw = max(220, len(text) * 9)
        out.append(f'<rect x="{cx+52}" y="{cy-24}" width="{tw}" height="30" rx="9" fill="#FFFFFF" stroke="#CBD5E1"/>')
        out.append(f'<text x="{cx+62}" y="{cy-3}" class="edge">{escape(text)}</text>')

    for name, entity in ENTITIES.items():
        x, y = POSITIONS[name]
        h = entity_height(entity)
        color = GROUPS[entity.group]["color"]
        border_dash = ' stroke-dasharray="9 6"' if entity.kind == "associative" else ""
        out.append(f'<g filter="url(#shadow)"><rect x="{x}" y="{y}" width="{BOX_W}" height="{h}" rx="16" fill="#FFFFFF" stroke="{color}" stroke-width="3"{border_dash}/>')
        if entity.kind == "weak":
            out.append(f'<rect x="{x+7}" y="{y+7}" width="{BOX_W-14}" height="{h-14}" rx="11" fill="none" stroke="{color}" stroke-width="2"/>')
        out.append(f'<path d="M {x+16} {y} H {x+BOX_W-16} Q {x+BOX_W} {y} {x+BOX_W} {y+16} V {y+HEADER_H} H {x} V {y+16} Q {x} {y} {x+16} {y}" fill="{color}"/>')
        out.append(f'<text x="{x+14}" y="{y+26}" class="entity" fill="#FFFFFF">{escape(name)}</text>')
        out.append(f'<text x="{x+BOX_W-14}" y="{y+51}" text-anchor="end" class="alias" fill="#FFFFFF">{escape(entity.fa)}</text>')
        badge = {"supertype": "SUPERTYPE", "subtype": "SUBTYPE", "weak": "WEAK", "associative": "ASSOC"}.get(entity.kind)
        if badge:
            bw = 42 + len(badge) * 8
            out.append(f'<rect x="{x+12}" y="{y+38}" width="{bw}" height="18" rx="8" fill="#FFFFFF" fill-opacity="0.24"/>')
            out.append(f'<text x="{x+12+bw/2}" y="{y+52}" text-anchor="middle" font-size="11" font-weight="800" fill="#FFFFFF">{badge}</text>')
        for index, (key, attr, typ) in enumerate(entity.attrs):
            ry = y + HEADER_H + index * ROW_H
            if index % 2:
                out.append(f'<rect x="{x+2}" y="{ry}" width="{BOX_W-4}" height="{ROW_H}" fill="#F8FAFC"/>')
            out.append(f'<line x1="{x+1}" y1="{ry}" x2="{x+BOX_W-1}" y2="{ry}" stroke="#E2E8F0"/>')
            nx = x + 15
            if key:
                badge_color = "#DBEAFE" if "PK" in key else "#FEF3C7"
                badge_text = "#1D4ED8" if "PK" in key else "#92400E"
                kw = 26 + len(key) * 8
                out.append(f'<rect x="{x+10}" y="{ry+5}" width="{kw}" height="21" rx="6" fill="{badge_color}"/>')
                out.append(f'<text x="{x+10+kw/2}" y="{ry+20}" text-anchor="middle" font-size="12" font-weight="800" fill="{badge_text}">{escape(key)}</text>')
                nx = x + 20 + kw
            out.append(f'<text x="{nx}" y="{ry+22}" class="attr">{escape(attr)}</text>')
            out.append(f'<text x="{x+BOX_W-14}" y="{ry+22}" text-anchor="end" class="type">{escape(typ)}</text>')
        out.append('</g>')

    out.extend(render_note(8370, 920, 700, "معنای تخصص سازی", (
        "d یعنی subtypeها مجزا هستند.",
        "o یعنی subtypeها می توانند هم پوشان باشند.",
        "خط دوبل یعنی پوشش کل یا Total.",
        "نقش ها subtype نیستند و با USER_ROLE تغییر می کنند.",
    ), "#7C3AED"))
    out.extend(render_note(8370, 1260, 700, "قواعد اقساط", (
        "طرح اقساط یا تمام اقساطی است یا ترکیبی.",
        "تمام اقساطی: پیش پرداخت برابر صفر و بدون رکورد DOWN_PAYMENT.",
        "ترکیبی: صفر کمتر از پیش پرداخت و کمتر از قیمت سفارش.",
        "کارمزد: مبلغ تامین شده ضربدر ۶ درصد ضربدر تعداد ماه.",
        "اسنپ شات مالی پس از ثبت نهایی تغییر نمی کند.",
    ), "#B45309"))
    out.extend(render_note(8370, 1660, 700, "گیت صدور", (
        "نقدی: تسویه کامل موفق.",
        "تمام اقساطی: تایید نهایی چک و مدارک.",
        "ترکیبی: تایید چک به علاوه پرداخت موفق پیش پرداخت.",
        "برای هر سفارش فقط یک مجوز موثر ایجاد می شود.",
    ), "#B45309"))
    out.extend(render_note(8370, 2010, 700, "یکپارچگی تراکنش", (
        "هر تعهد می تواند چند PAYMENT_INTENT داشته باشد.",
        "هر intent چند تلاش درگاه دارد اما فقط یک موفقیت معتبر.",
        "REVIEW_CASE فقط یک تصمیم نهایی دارد.",
        "نسخه مدارک دیده شده در REVIEW_CASE_DOCUMENT ثابت می ماند.",
        "اختلاف گردکردن فقط در قسط آخر اعمال می شود.",
    ), "#7C3AED"))
    out.extend(render_note(8370, 2410, 700, "تصمیم باز PRD", (
        "تعداد چک ها و نحوه پوشش اقساط هنوز policy driven است.",
        "نوع کاغذی یا الکترونیکی چک هنوز subtype قطعی نشده است.",
        "در صورت افزودن خانواده محصول جدید، تخصص محصول بازنگری شود.",
    ), "#DC2626"))
    out.extend(render_note(8370, 2730, 700, "نشانه های موجودیت", (
        "WEAK: کلید جزئی همراه کلید مالک.",
        "ASSOC: موجودیت واسط رابطه چند به چند.",
        "SUPERTYPE و SUBTYPE: وراثت معنایی پایدار.",
        "وضعیت های گذرا subtype نشده اند.",
    ), "#2563EB"))

    out.extend([
        '<rect x="80" y="5320" width="9040" height="390" rx="28" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>',
        '<text x="125" y="5380" font-size="28" font-weight="900">راهنمای EER و دامنه نسخه</text>',
        '<text x="125" y="5430" class="legend">PK کلید اصلی، FK کلید خارجی، UK کلید یکتا؛ خط پیوسته رابطه شناسایی کننده و خط چین رابطه غیرشناسایی کننده است.</text>',
        '<text x="125" y="5475" class="legend">موجودیت های WEAK با قاب دوبل و موجودیت های ASSOC با قاب خط چین نمایش داده شده اند. حروف d و o قیود Disjoint و Overlapping هستند.</text>',
        '<text x="125" y="5520" class="legend">PAYMENT_PLAN انتخاب تسویه حساب را از ماهیت سفارش جدا می کند؛ PAYABLE_OBLIGATION مقصد یکتای PAYMENT_INTENT است و FKهای چندمنظوره را حذف می کند.</text>',
        '<text x="125" y="5565" class="legend">این نسخه هسته تراکنشی، رزرو، استعلام، اقساط، چک، بررسی، صدور و حسابرسی را پوشش می دهد؛ محتوا، CRM و پشتیبانی در مدل های تکمیلی می آیند.</text>',
        '<text x="125" y="5610" class="legend">مبالغ در کوچک ترین واحد پولی ذخیره می شوند؛ نرخ ۶ درصد ماهانه در سیاست نسخه بندی و در financial_snapshot ثابت می شود.</text>',
        '<text x="9060" y="5665" text-anchor="end" font-size="16" fill="#94A3B8">Derived from approved Ghestiroo PRD — EER v1 — 2026-09-21</text>',
        '</svg>',
    ])
    return "\n".join(out)


NOTES = """# قیود مدل EER قسطی روو

این فایل همراه نمودار `EER_قسطی_روو.svg` است و قیود معنایی‌ای را ثبت می‌کند که صرفاً با کلید خارجی قابل بیان نیستند.

## تخصص‌سازی‌ها

- `ACTOR → USER_ACCOUNT | SYSTEM_ACTOR`: کامل و مجزا (`total, disjoint`).
- `USER_ACCOUNT → CUSTOMER_PROFILE | STAFF_PROFILE`: کامل و هم‌پوشان (`total, overlapping`). یک کارمند می‌تواند مشتری نیز باشد.
- `TRAVEL_PRODUCT → TRANSPORT_PRODUCT | HOTEL_PRODUCT | TOUR_PRODUCT`: کامل و مجزا در دامنه MVP.
- `TRANSPORT_PRODUCT → FLIGHT_PRODUCT | TRAIN_PRODUCT | BUS_PRODUCT`: کامل و مجزا.
- `PAYMENT_PLAN → CASH_PAYMENT_PLAN | INSTALLMENT_PLAN`: کامل و مجزا.
- `INSTALLMENT_PLAN → FULL_INSTALLMENT_PLAN | HYBRID_INSTALLMENT_PLAN`: کامل و مجزا.
- `PAYABLE_OBLIGATION → CASH_BALANCE | DOWN_PAYMENT | INSTALLMENT`: کامل و مجزا.

## قواعد مالی

- `P`: مبلغ نهایی سفارش، `D`: پیش‌پرداخت، `B = P - D`: مبلغ تأمین‌شده و `N`: تعداد ماه.
- کارمزد ساده و غیرمرکب: `F = B × 0.06 × N`.
- مجموع اقساط: `A = B + F` و کل تعهد مشتری: `T = D + A = P + F`.
- در `FULL_INSTALLMENT_PLAN` مقدار `D = 0` است و هیچ رکورد `DOWN_PAYMENT` ساخته نمی‌شود.
- در `HYBRID_INSTALLMENT_PLAN` باید `0 < D < P` باشد و دقیقاً یک `DOWN_PAYMENT` وجود داشته باشد.
- تعداد `INSTALLMENT`ها دقیقاً برابر `term_months` و مجموع آن‌ها برابر `A` است؛ اختلاف گردکردن فقط روی قسط آخر می‌نشیند.
- ترکیب `(payment_plan_id, installment_no)` برای اقساط یکتا است.
- طرح و `financial_snapshot` پس از ثبت نهایی تغییرناپذیرند؛ اصلاح مالی نیازمند نسخه یا طرح جدید است.

## پرداخت و صدور

- هر `PAYABLE_OBLIGATION` می‌تواند چند `PAYMENT_INTENT` داشته باشد؛ هر intent می‌تواند چند تلاش `PAYMENT_TRANSACTION` داشته باشد.
- برای هر تعهد، حداکثر یک تسویه موفق معتبر است؛ idempotency و محدودیت یکتا باید پرداخت تکراری را مسدود کنند.
- صدور نقدی نیازمند تسویه کامل است.
- صدور تمام‌اقساطی نیازمند تصمیم نهایی تأیید است.
- صدور ترکیبی علاوه بر تأیید، نیازمند تسویه موفق `DOWN_PAYMENT` است.
- برای هر سفارش حداکثر یک `ISSUANCE_AUTHORIZATION` مؤثر وجود دارد.

## بررسی چک

- پس از ارسال طرح اقساط، حداقل یک `CHEQUE_GUARANTEE` لازم است؛ تعداد و پوشش چک‌ها تابع سیاست است و هنوز تصمیم باز PRD محسوب می‌شود.
- `CHEQUE_DOCUMENT` نسخه‌ای و تغییرناپذیر است؛ `REVIEW_CASE_DOCUMENT` دقیقاً نسخه‌هایی را ثبت می‌کند که در آن دور بررسی دیده شده‌اند.
- در هر لحظه فقط یک `REVIEW_CASE` باز برای یک طرح مجاز است.
- هر پرونده بسته دقیقاً یک `REVIEW_DECISION` نهایی دارد؛ رد یا درخواست اصلاح باید دلیل قابل‌نمایش داشته باشد.
- ترکیب `(payment_plan_id, round_no)` در `REVIEW_DECISION` یکتا است.

## موجودیت‌های ضعیف و واسط

- ضعیف: `ORDER_ITEM`, `ORDER_TRAVELER`, `ISSUED_DOCUMENT`, `POLICY_TERM`, `CHEQUE_GUARANTEE`, `CHEQUE_DOCUMENT`, `REVIEW_CASE`, `PAYMENT_TRANSACTION`.
- واسط: `USER_ROLE`, `PRODUCT_OFFER`, `ORDER_ITEM_TRAVELER`, `REVIEW_CASE_DOCUMENT`.
- وضعیت‌های گذرا و نقش‌های قابل‌تغییر به subtype تبدیل نشده‌اند.
- شناسه‌های بیرونی پیشنهاد و رزرو به‌ترتیب با تامین‌کننده یکتا می‌شوند: `(supplier_id, external_offer_id)` و `(supplier_id, external_booking_id)`.
"""


def main() -> None:
    OUT_SVG.write_text(make_svg(), encoding="utf-8")
    OUT_NOTES.write_text(NOTES, encoding="utf-8")
    print("EER SVG and constraints created")


if __name__ == "__main__":
    main()
