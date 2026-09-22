from __future__ import annotations

from dataclasses import dataclass
from html import escape
from pathlib import Path


ROOT = Path(r"C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo")
OUT_SVG = ROOT / "ERD_قسطی_روو.svg"
OUT_MMD = ROOT / "ERD_قسطی_روو.mmd"

CANVAS_W = 6600
CANVAS_H = 4250
BOX_W = 500
HEADER_H = 76
ROW_H = 36


@dataclass(frozen=True)
class Entity:
    name: str
    fa: str
    group: str
    attrs: tuple[tuple[str, str, str], ...]


@dataclass(frozen=True)
class Relation:
    source: str
    target: str
    label: str
    card: str
    optional: bool = False
    route: str = "auto"


GROUPS = {
    "identity": {"title": "هویت و دسترسی", "subtitle": "Identity and Access", "x": 80, "y": 210, "w": 780, "h": 3340, "color": "#2563EB", "fill": "#EFF6FF"},
    "commerce": {"title": "کاتالوگ سفارش و رزرو", "subtitle": "Commerce and Booking", "x": 910, "y": 210, "w": 2190, "h": 3340, "color": "#0F766E", "fill": "#F0FDFA"},
    "finance": {"title": "اقساط پرداخت و بررسی چک", "subtitle": "Installments and Payments", "x": 3150, "y": 210, "w": 2250, "h": 3340, "color": "#B45309", "fill": "#FFFBEB"},
    "governance": {"title": "حسابرسی", "subtitle": "Audit", "x": 5450, "y": 210, "w": 1060, "h": 3340, "color": "#7C3AED", "fill": "#F5F3FF"},
}


ENTITIES = {
    "USER_ACCOUNT": Entity(
        "USER_ACCOUNT", "حساب کاربر", "identity",
        (("PK", "user_id", "uuid"), ("UK", "email", "string"), ("UK", "mobile", "string"), ("", "full_name", "string"), ("", "status", "enum"), ("", "created_at", "datetime")),
    ),
    "ROLE": Entity(
        "ROLE", "نقش", "identity",
        (("PK", "role_id", "uuid"), ("UK", "code", "string"), ("", "title", "string"), ("", "status", "enum")),
    ),
    "USER_ROLE": Entity(
        "USER_ROLE", "نقش های کاربر", "identity",
        (("PK FK", "user_id", "uuid"), ("PK FK", "role_id", "uuid"), ("", "assigned_at", "datetime"), ("FK", "assigned_by", "uuid")),
    ),
    "SUPPLIER": Entity(
        "SUPPLIER", "تامین کننده", "commerce",
        (("PK", "supplier_id", "uuid"), ("", "name", "string"), ("", "provider_type", "enum"), ("", "status", "enum"), ("", "api_config_ref", "string")),
    ),
    "TRAVEL_PRODUCT": Entity(
        "TRAVEL_PRODUCT", "محصول سفر", "commerce",
        (("PK", "product_id", "uuid"), ("", "product_type", "enum"), ("", "title", "string"), ("", "booking_mode", "enum"), ("", "installment_enabled", "bool"), ("", "status", "enum")),
    ),
    "PRODUCT_OFFER": Entity(
        "PRODUCT_OFFER", "پیشنهاد قابل رزرو", "commerce",
        (("PK", "offer_id", "uuid"), ("FK", "product_id", "uuid"), ("FK", "supplier_id", "uuid"), ("UK", "external_offer_id", "string"), ("", "price_minor", "bigint"), ("", "currency", "string"), ("", "capacity", "int"), ("", "expires_at", "datetime")),
    ),
    "CUSTOMER_ORDER": Entity(
        "CUSTOMER_ORDER", "سفارش مشتری", "commerce",
        (("PK", "order_id", "uuid"), ("FK", "customer_id", "uuid"), ("UK", "order_number", "string"), ("", "payment_mode", "enum"), ("", "total_minor", "bigint"), ("", "currency", "string"), ("", "status", "enum"), ("", "contact_snapshot", "json")),
    ),
    "ORDER_ITEM": Entity(
        "ORDER_ITEM", "ردیف سفارش", "commerce",
        (("PK", "order_item_id", "uuid"), ("FK", "order_id", "uuid"), ("FK", "offer_id", "uuid"), ("", "title_snapshot", "string"), ("", "quantity", "int"), ("", "unit_price_minor", "bigint"), ("", "rules_snapshot", "json")),
    ),
    "ORDER_TRAVELER": Entity(
        "ORDER_TRAVELER", "مسافر سفارش", "commerce",
        (("PK", "traveler_id", "uuid"), ("FK", "order_id", "uuid"), ("", "full_name", "string"), ("", "birth_date", "date"), ("", "identity_ref", "string"), ("", "passport_ref", "string")),
    ),
    "ORDER_ITEM_TRAVELER": Entity(
        "ORDER_ITEM_TRAVELER", "تخصیص مسافر", "commerce",
        (("PK FK", "order_item_id", "uuid"), ("PK FK", "traveler_id", "uuid"), ("", "traveler_role", "enum"), ("", "fare_snapshot", "json")),
    ),
    "BOOKING": Entity(
        "BOOKING", "رزرو تامین کننده", "commerce",
        (("PK", "booking_id", "uuid"), ("FK", "order_item_id", "uuid"), ("FK", "supplier_id", "uuid"), ("UK", "external_booking_id", "string"), ("", "status", "enum"), ("", "hold_expires_at", "datetime"), ("", "confirmed_at", "datetime")),
    ),
    "ISSUED_DOCUMENT": Entity(
        "ISSUED_DOCUMENT", "سند صادرشده", "commerce",
        (("PK", "document_id", "uuid"), ("FK", "booking_id", "uuid"), ("", "document_type", "enum"), ("", "storage_key", "string"), ("", "status", "enum"), ("", "issued_at", "datetime")),
    ),
    "INSTALLMENT_POLICY": Entity(
        "INSTALLMENT_POLICY", "سیاست اقساط", "finance",
        (("PK", "policy_id", "uuid"), ("UK", "version", "int"), ("", "monthly_fee_rate", "decimal"), ("", "allowed_months", "json"), ("", "min_down_payment", "bigint"), ("", "rounding_rule", "string"), ("", "status", "enum"), ("", "effective_from", "datetime")),
    ),
    "INSTALLMENT_PLAN": Entity(
        "INSTALLMENT_PLAN", "طرح اقساط سفارش", "finance",
        (("PK", "plan_id", "uuid"), ("FK", "order_id", "uuid"), ("FK", "policy_id", "uuid"), ("", "term_months", "int"), ("", "down_payment_minor", "bigint"), ("", "financed_minor", "bigint"), ("", "fee_minor", "bigint"), ("", "commitment_minor", "bigint"), ("", "financial_snapshot", "json"), ("", "status", "enum")),
    ),
    "INSTALLMENT": Entity(
        "INSTALLMENT", "قسط", "finance",
        (("PK", "installment_id", "uuid"), ("FK", "plan_id", "uuid"), ("UK", "installment_no", "int"), ("", "amount_minor", "bigint"), ("", "due_date", "date"), ("", "paid_minor", "bigint"), ("", "status", "enum"), ("", "paid_at", "datetime")),
    ),
    "PAYMENT_INTENT": Entity(
        "PAYMENT_INTENT", "دستور پرداخت", "finance",
        (("PK", "payment_intent_id", "uuid"), ("FK", "order_id", "uuid"), ("FK", "plan_id", "uuid"), ("FK", "installment_id", "uuid"), ("", "purpose", "enum"), ("", "amount_minor", "bigint"), ("UK", "idempotency_key", "string"), ("", "status", "enum")),
    ),
    "PAYMENT_TRANSACTION": Entity(
        "PAYMENT_TRANSACTION", "تراکنش درگاه", "finance",
        (("PK", "transaction_id", "uuid"), ("FK", "payment_intent_id", "uuid"), ("", "gateway", "string"), ("UK", "gateway_ref", "string"), ("", "amount_minor", "bigint"), ("", "status", "enum"), ("", "confirmed_at", "datetime")),
    ),
    "DOWN_PAYMENT": Entity(
        "DOWN_PAYMENT", "پیش پرداخت", "finance",
        (("PK", "down_payment_id", "uuid"), ("FK UK", "plan_id", "uuid"), ("FK", "payment_intent_id", "uuid"), ("FK", "confirmed_transaction_id", "uuid"), ("", "required_minor", "bigint"), ("", "paid_minor", "bigint"), ("", "status", "enum"), ("", "paid_at", "datetime")),
    ),
    "CHEQUE": Entity(
        "CHEQUE", "چک", "finance",
        (("PK", "cheque_id", "uuid"), ("FK", "plan_id", "uuid"), ("", "sequence_no", "int"), ("", "sayad_ref", "string"), ("", "bank", "string"), ("", "amount_minor", "bigint"), ("", "due_date", "date"), ("", "status", "enum")),
    ),
    "FILE_OBJECT": Entity(
        "FILE_OBJECT", "فایل امن", "finance",
        (("PK", "file_id", "uuid"), ("UK", "storage_key", "string"), ("", "mime_type", "string"), ("", "size_bytes", "bigint"), ("", "checksum", "string"), ("", "retention_until", "datetime")),
    ),
    "CHEQUE_DOCUMENT": Entity(
        "CHEQUE_DOCUMENT", "مدرک چک", "finance",
        (("PK", "cheque_document_id", "uuid"), ("FK", "cheque_id", "uuid"), ("FK", "file_id", "uuid"), ("FK", "uploaded_by", "uuid"), ("", "version_no", "int"), ("", "document_type", "enum"), ("", "status", "enum"), ("", "uploaded_at", "datetime")),
    ),
    "REVIEW_CASE": Entity(
        "REVIEW_CASE", "پرونده بررسی", "finance",
        (("PK", "review_case_id", "uuid"), ("FK", "plan_id", "uuid"), ("", "round_no", "int"), ("", "status", "enum"), ("", "opened_at", "datetime"), ("", "closed_at", "datetime")),
    ),
    "REVIEW_DECISION": Entity(
        "REVIEW_DECISION", "تصمیم بررسی", "finance",
        (("PK", "decision_id", "uuid"), ("FK", "review_case_id", "uuid"), ("FK", "reviewer_user_id", "uuid"), ("", "decision", "enum"), ("", "public_reason", "string"), ("", "internal_note", "text"), ("", "decided_at", "datetime")),
    ),
    "ISSUANCE_AUTHORIZATION": Entity(
        "ISSUANCE_AUTHORIZATION", "مجوز چاپ یا صدور", "finance",
        (("PK", "authorization_id", "uuid"), ("FK", "order_id", "uuid"), ("FK", "plan_id", "uuid"), ("FK", "down_payment_id", "uuid"), ("UK", "idempotency_key", "string"), ("", "gate_snapshot", "json"), ("", "status", "enum"), ("", "authorized_at", "datetime")),
    ),
    "AUDIT_EVENT": Entity(
        "AUDIT_EVENT", "رخداد حسابرسی", "governance",
        (("PK", "audit_event_id", "uuid"), ("FK", "actor_user_id", "uuid"), ("FK", "order_id", "uuid"), ("FK", "plan_id", "uuid"), ("", "action", "string"), ("", "object_type", "string"), ("", "result", "string"), ("", "occurred_at", "datetime")),
    ),
}


POSITIONS = {
    "USER_ACCOUNT": (200, 360), "ROLE": (200, 960), "USER_ROLE": (200, 1510),
    "SUPPLIER": (1030, 350), "TRAVEL_PRODUCT": (1690, 350), "PRODUCT_OFFER": (2350, 350),
    "CUSTOMER_ORDER": (1030, 1240), "ORDER_ITEM": (1690, 1240), "ORDER_TRAVELER": (2350, 1240),
    "BOOKING": (1030, 2190), "ORDER_ITEM_TRAVELER": (1690, 2190), "ISSUED_DOCUMENT": (2350, 2190),
    "INSTALLMENT_POLICY": (3270, 350), "INSTALLMENT_PLAN": (3930, 350), "INSTALLMENT": (4590, 350),
    "REVIEW_CASE": (3270, 1270), "CHEQUE": (3930, 1270), "REVIEW_DECISION": (4590, 1270),
    "CHEQUE_DOCUMENT": (3270, 2180), "FILE_OBJECT": (3930, 2180), "PAYMENT_INTENT": (4590, 2180),
    "PAYMENT_TRANSACTION": (3270, 2960), "ISSUANCE_AUTHORIZATION": (3930, 2960), "DOWN_PAYMENT": (4590, 2960),
    "AUDIT_EVENT": (5730, 620),
}


RELATIONS = (
    Relation("USER_ACCOUNT", "USER_ROLE", "has", "1 : 0..*"),
    Relation("ROLE", "USER_ROLE", "grants", "1 : 0..*"),
    Relation("SUPPLIER", "PRODUCT_OFFER", "supplies", "1 : 0..*"),
    Relation("TRAVEL_PRODUCT", "PRODUCT_OFFER", "offers", "1 : 0..*"),
    Relation("USER_ACCOUNT", "CUSTOMER_ORDER", "places", "0..1 : 0..*", True, "top"),
    Relation("CUSTOMER_ORDER", "ORDER_ITEM", "contains", "1 : 1..*"),
    Relation("PRODUCT_OFFER", "ORDER_ITEM", "snapshotted in", "0..1 : 0..*", True),
    Relation("CUSTOMER_ORDER", "ORDER_TRAVELER", "includes", "1 : 0..*"),
    Relation("ORDER_ITEM", "ORDER_ITEM_TRAVELER", "covers", "1 : 0..*"),
    Relation("ORDER_TRAVELER", "ORDER_ITEM_TRAVELER", "assigned", "1 : 0..*"),
    Relation("ORDER_ITEM", "BOOKING", "fulfilled by", "1 : 0..*"),
    Relation("SUPPLIER", "BOOKING", "confirms", "1 : 0..*", False, "leftlane"),
    Relation("BOOKING", "ISSUED_DOCUMENT", "issues", "1 : 0..*"),
    Relation("INSTALLMENT_POLICY", "INSTALLMENT_PLAN", "governs", "1 : 0..*"),
    Relation("CUSTOMER_ORDER", "INSTALLMENT_PLAN", "requests", "1 : 0..1", True, "top2"),
    Relation("INSTALLMENT_PLAN", "INSTALLMENT", "schedules", "1 : 1..*"),
    Relation("INSTALLMENT_PLAN", "REVIEW_CASE", "reviewed in", "1 : 0..*"),
    Relation("INSTALLMENT_PLAN", "CHEQUE", "secured by", "1 : 0..*"),
    Relation("REVIEW_CASE", "REVIEW_DECISION", "records", "1 : 0..*", False, "rowabove"),
    Relation("CHEQUE", "CHEQUE_DOCUMENT", "evidenced by", "1 : 0..*"),
    Relation("FILE_OBJECT", "CHEQUE_DOCUMENT", "stores", "1 : 0..1", True),
    Relation("USER_ACCOUNT", "CHEQUE_DOCUMENT", "uploads", "1 : 0..*", False, "bottom"),
    Relation("USER_ACCOUNT", "REVIEW_DECISION", "decides", "1 : 0..*", False, "top3"),
    Relation("CUSTOMER_ORDER", "PAYMENT_INTENT", "requires", "1 : 0..*", False, "bottom2"),
    Relation("INSTALLMENT_PLAN", "PAYMENT_INTENT", "funds", "0..1 : 0..*", True, "financeouter1"),
    Relation("INSTALLMENT", "PAYMENT_INTENT", "payable by", "0..1 : 0..*", True),
    Relation("PAYMENT_INTENT", "PAYMENT_TRANSACTION", "attempts", "1 : 0..*", False, "financebottom1"),
    Relation("INSTALLMENT_PLAN", "DOWN_PAYMENT", "requires", "1 : 0..1", True, "financeouter2"),
    Relation("PAYMENT_INTENT", "DOWN_PAYMENT", "collects", "0..1 : 0..1", True),
    Relation("PAYMENT_TRANSACTION", "DOWN_PAYMENT", "settles", "0..1 : 0..1", True, "financebottom2"),
    Relation("INSTALLMENT_PLAN", "ISSUANCE_AUTHORIZATION", "gates", "1 : 0..1", True, "financeleftouter"),
    Relation("DOWN_PAYMENT", "ISSUANCE_AUTHORIZATION", "satisfies when required", "0..1 : 0..1", True),
    Relation("ISSUANCE_AUTHORIZATION", "BOOKING", "authorizes", "0..1 : 0..*", True, "bottom3"),
    Relation("USER_ACCOUNT", "AUDIT_EVENT", "acts", "0..1 : 0..*", True, "top4"),
    Relation("CUSTOMER_ORDER", "AUDIT_EVENT", "audited", "1 : 0..*", False, "bottom4"),
    Relation("INSTALLMENT_PLAN", "AUDIT_EVENT", "audited", "0..1 : 0..*", True, "rightlane"),
)


def entity_height(entity: Entity) -> int:
    return HEADER_H + len(entity.attrs) * ROW_H + 18


def relation_path(source: str, target: str, route: str, index: int):
    sx, sy = POSITIONS[source]
    tx, ty = POSITIONS[target]
    sh = entity_height(ENTITIES[source])
    th = entity_height(ENTITIES[target])
    scx, scy = sx + BOX_W / 2, sy + sh / 2
    tcx, tcy = tx + BOX_W / 2, ty + th / 2

    if route.startswith("top"):
        lane_index = int(route[3:] or "1")
        lane_y = 205 - lane_index * 34
        start = (sx + BOX_W, scy) if tcx >= scx else (sx, scy)
        finish = (tx, tcy) if tcx >= scx else (tx + BOX_W, tcy)
        points = [start, (start[0] + (28 if tcx >= scx else -28), start[1]), (start[0] + (28 if tcx >= scx else -28), lane_y), (finish[0] - (28 if tcx >= scx else -28), lane_y), (finish[0] - (28 if tcx >= scx else -28), finish[1]), finish]
    elif route.startswith("bottom"):
        lane_index = int(route[6:] or "1")
        lane_y = 3575 + lane_index * 40
        start = (sx + BOX_W, scy) if tcx >= scx else (sx, scy)
        finish = (tx, tcy) if tcx >= scx else (tx + BOX_W, tcy)
        points = [start, (start[0] + (28 if tcx >= scx else -28), start[1]), (start[0] + (28 if tcx >= scx else -28), lane_y), (finish[0] - (28 if tcx >= scx else -28), lane_y), (finish[0] - (28 if tcx >= scx else -28), finish[1]), finish]
    elif route == "leftlane":
        lane_x = 965
        start = (sx, scy)
        finish = (tx, tcy)
        points = [start, (lane_x, start[1]), (lane_x, finish[1]), finish]
    elif route == "rightlane":
        lane_x = 5430
        clear_y = sy + sh + 55
        start = (scx, sy + sh)
        finish = (tx, tcy)
        points = [start, (scx, clear_y), (lane_x, clear_y), (lane_x, finish[1]), finish]
    elif route == "rowabove":
        lane_y = min(sy, ty) - 100
        start = (scx, sy)
        finish = (tcx, ty)
        mid_x = (scx + tcx) / 2
        points = [start, (scx, lane_y), (mid_x, lane_y), (tcx, lane_y), finish]
    elif route.startswith("financeouter"):
        lane_index = int(route[12:] or "1")
        lane_x = 5310 + lane_index * 30
        clear_y = sy + sh + 55
        start = (scx, sy + sh)
        finish = (tx + BOX_W, tcy)
        mid_y = (clear_y + tcy) / 2
        points = [start, (scx, clear_y), (lane_x, clear_y), (lane_x, mid_y), (lane_x, tcy), finish]
    elif route.startswith("financebottom"):
        lane_index = int(route[13:] or "1")
        lane_y = 3410 + lane_index * 45
        start = (scx, sy + sh)
        finish = (tcx, ty + th)
        mid_x = (scx + tcx) / 2
        points = [start, (scx, lane_y), (mid_x, lane_y), (tcx, lane_y), finish]
    elif route == "financeleftouter":
        clear_y = sy + sh + 55
        lane_x = 3225
        lane_y = 3520
        start = (scx, sy + sh)
        finish = (tcx, ty + th)
        mid_y = (clear_y + lane_y) / 2
        points = [start, (scx, clear_y), (lane_x, clear_y), (lane_x, mid_y), (lane_x, lane_y), (tcx, lane_y), finish]
    elif abs(tcx - scx) >= abs(tcy - scy):
        direction = 1 if tcx >= scx else -1
        start = (sx + BOX_W if direction > 0 else sx, scy)
        finish = (tx if direction > 0 else tx + BOX_W, tcy)
        mx = (start[0] + finish[0]) / 2 + ((index % 3) - 1) * 22
        points = [start, (mx, start[1]), (mx, finish[1]), finish]
    else:
        direction = 1 if tcy >= scy else -1
        start = (scx, sy + sh if direction > 0 else sy)
        finish = (tcx, ty if direction > 0 else ty + th)
        my = (start[1] + finish[1]) / 2 + ((index % 3) - 1) * 22
        points = [start, (start[0], my), (finish[0], my), finish]
    return points


def rounded_path(points):
    return "M " + " L ".join(f"{x:.0f} {y:.0f}" for x, y in points)


def make_svg() -> str:
    lines = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{CANVAS_W}" height="{CANVAS_H}" viewBox="0 0 {CANVAS_W} {CANVAS_H}">',
        '<defs>',
        '<filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="7" stdDeviation="10" flood-color="#0F172A" flood-opacity="0.10"/></filter>',
        '<marker id="dot" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5"><circle cx="5" cy="5" r="3" fill="#64748B"/></marker>',
        '<style><![CDATA[',
        'text{font-family:"Segoe UI","Tahoma","Arial",sans-serif;fill:#0F172A} .small{font-size:19px} .attr{font-size:21px} .type{font-size:18px;fill:#64748B} .groupTitle{font-size:30px;font-weight:700} .groupSub{font-size:18px;fill:#64748B} .entity{font-size:26px;font-weight:800;letter-spacing:.4px} .alias{font-size:19px} .edgeLabel{font-size:17px;font-weight:600;fill:#334155} .legend{font-size:20px;fill:#475569}',
        ']]></style>',
        '</defs>',
        '<rect width="100%" height="100%" fill="#F8FAFC"/>',
        '<text x="3300" y="70" text-anchor="middle" font-size="46" font-weight="800" direction="rtl">نمودار موجودیت ارتباط هسته تراکنشی قسطی روو</text>',
        '<text x="3300" y="118" text-anchor="middle" font-size="22" fill="#64748B">Core booking, installment, cheque review and issuance data model — Version 1</text>',
    ]

    for group in GROUPS.values():
        lines.append(f'<rect x="{group["x"]}" y="{group["y"]}" width="{group["w"]}" height="{group["h"]}" rx="30" fill="{group["fill"]}" stroke="{group["color"]}" stroke-width="3" stroke-dasharray="12 10" opacity="0.96"/>')
        lines.append(f'<text x="{group["x"] + 34}" y="{group["y"] + 52}" class="groupTitle" fill="{group["color"]}">{escape(group["title"])}</text>')
        lines.append(f'<text x="{group["x"] + 34}" y="{group["y"] + 84}" class="groupSub">{escape(group["subtitle"])}</text>')

    # Relationships render below entities so entity cards remain legible.
    for index, rel in enumerate(RELATIONS):
        points = relation_path(rel.source, rel.target, rel.route, index)
        style = 'stroke-dasharray="12 8"' if rel.optional else ''
        color = "#94A3B8" if rel.optional else "#64748B"
        lines.append(f'<path d="{rounded_path(points)}" fill="none" stroke="{color}" stroke-width="3" {style} marker-start="url(#dot)" marker-end="url(#dot)"/>')
        mid = points[len(points) // 2]
        label = f'{rel.card}  {rel.label}'
        label_w = max(120, len(label) * 10)
        lines.append(f'<rect x="{mid[0] - label_w/2:.0f}" y="{mid[1] - 23:.0f}" width="{label_w}" height="30" rx="10" fill="#FFFFFF" fill-opacity="0.94" stroke="#E2E8F0"/>')
        lines.append(f'<text x="{mid[0]:.0f}" y="{mid[1] - 2:.0f}" text-anchor="middle" class="edgeLabel">{escape(label)}</text>')

    for entity_id, entity in ENTITIES.items():
        x, y = POSITIONS[entity_id]
        h = entity_height(entity)
        group = GROUPS[entity.group]
        lines.append(f'<g filter="url(#shadow)"><rect x="{x}" y="{y}" width="{BOX_W}" height="{h}" rx="18" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>')
        lines.append(f'<path d="M {x+18} {y} H {x+BOX_W-18} Q {x+BOX_W} {y} {x+BOX_W} {y+18} V {y+HEADER_H} H {x} V {y+18} Q {x} {y} {x+18} {y}" fill="{group["color"]}"/>')
        lines.append(f'<text x="{x+22}" y="{y+33}" class="entity" fill="#FFFFFF">{escape(entity.name)}</text>')
        lines.append(f'<text x="{x+BOX_W-20}" y="{y+62}" text-anchor="end" class="alias" fill="#FFFFFF" direction="rtl">{escape(entity.fa)}</text>')
        for row_index, (key, name, typ) in enumerate(entity.attrs):
            row_y = y + HEADER_H + row_index * ROW_H
            if row_index % 2 == 1:
                lines.append(f'<rect x="{x+1}" y="{row_y}" width="{BOX_W-2}" height="{ROW_H}" fill="#F8FAFC"/>')
            lines.append(f'<line x1="{x}" y1="{row_y}" x2="{x+BOX_W}" y2="{row_y}" stroke="#E2E8F0" stroke-width="1"/>')
            if key:
                badge_color = "#DBEAFE" if "PK" in key else "#FEF3C7"
                badge_text = "#1D4ED8" if "PK" in key else "#92400E"
                badge_w = 30 + len(key) * 10
                lines.append(f'<rect x="{x+12}" y="{row_y+7}" width="{badge_w}" height="23" rx="7" fill="{badge_color}"/>')
                lines.append(f'<text x="{x+12+badge_w/2:.0f}" y="{row_y+24}" text-anchor="middle" font-size="14" font-weight="800" fill="{badge_text}">{escape(key)}</text>')
                name_x = x + 24 + badge_w
            else:
                name_x = x + 18
            lines.append(f'<text x="{name_x}" y="{row_y+25}" class="attr">{escape(name)}</text>')
            lines.append(f'<text x="{x+BOX_W-18}" y="{row_y+25}" text-anchor="end" class="type">{escape(typ)}</text>')
        lines.append('</g>')

    lines.extend([
        '<rect x="110" y="3675" width="6380" height="440" rx="28" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>',
        '<text x="150" y="3730" font-size="27" font-weight="800">راهنما و تصمیم های مدل</text>',
        '<text x="150" y="3780" class="legend">PK کلید اصلی   FK کلید خارجی   UK کلید یکتا   خط چین رابطه اختیاری یا غیرشناسایی کننده</text>',
        '<text x="150" y="3830" class="legend">ORDER تعهد تجاری و مالی مشتری است؛ BOOKING اجرای رزرو نزد تامین کننده است و ممکن است پس از تایید و مجوز صدور ایجاد شود.</text>',
        '<text x="150" y="3880" class="legend">مبالغ در کوچک ترین واحد پولی ذخیره می شوند؛ سیاست ۶ درصد ماهانه در INSTALLMENT_POLICY نسخه بندی و در INSTALLMENT_PLAN اسنپ شات می شود.</text>',
        '<text x="150" y="3930" class="legend">DOWN_PAYMENT وضعیت پیش پرداخت را مستقل نگه می دارد؛ PAYMENT_INTENT هدف پرداخت را از تلاش های واقعی درگاه جدا می کند.</text>',
        '<text x="150" y="3980" class="legend">نوع و تعداد چک ها هنوز تصمیم باز است؛ ساختار CHEQUE و CHEQUE_DOCUMENT امکان چند چک و چند نسخه مدرک را نگه می دارد.</text>',
        '<text x="150" y="4030" class="legend">دامنه این نسخه: هویت، سفارش، رزرو، اقساط، پرداخت، بررسی چک، مجوز صدور و حسابرسی. محتوا، پشتیبانی و CRM در ERDهای تکمیلی مدل می شوند.</text>',
        '<text x="6450" y="4090" text-anchor="end" font-size="17" fill="#94A3B8">Derived from approved PRD — 2026-09-21</text>',
        '</svg>',
    ])
    return "\n".join(lines)


def make_mermaid() -> str:
    lines = ["erDiagram", "    direction LR"]
    cardinality = {"1": "||", "0..1": "o|", "1..*": "|{", "0..*": "o{"}
    for rel in RELATIONS:
        left_card, right_card = (part.strip() for part in rel.card.split(":"))
        left = cardinality[left_card]
        right = cardinality[right_card]
        connector = ".." if rel.optional else "--"
        lines.append(f"    {rel.source} {left}{connector}{right} {rel.target} : {rel.label.replace(' ', '_')}")
    lines.append("")
    for entity in ENTITIES.values():
        lines.append(f"    {entity.name} {{")
        for key, name, typ in entity.attrs:
            key_part = " " + key.replace(" ", ", ") if key else ""
            lines.append(f"        {typ} {name}{key_part}")
        lines.append("    }")
    return "\n".join(lines) + "\n"


def main():
    OUT_SVG.write_text(make_svg(), encoding="utf-8")
    OUT_MMD.write_text(make_mermaid(), encoding="utf-8")
    print("ERD SVG and Mermaid source created")


if __name__ == "__main__":
    main()
