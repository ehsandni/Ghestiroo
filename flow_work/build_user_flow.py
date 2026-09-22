from __future__ import annotations

from dataclasses import dataclass
from html import escape
from pathlib import Path


ROOT = Path(r"C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo")
OUT_SVG = ROOT / "UserFlow_Flowchart_قسطی_روو.svg"
OUT_MMD = ROOT / "UserFlow_Flowchart_قسطی_روو.mmd"

W = 5200
H = 3650


@dataclass(frozen=True)
class Node:
    ident: str
    title: str
    subtitle: str
    lane: str
    shape: str
    x: int
    y: int
    w: int
    h: int
    tone: str = "normal"


@dataclass(frozen=True)
class Edge:
    source: str
    target: str
    label: str = ""
    source_port: str = "left"
    target_port: str = "right"
    via: tuple[tuple[int, int], ...] = ()
    style: str = "normal"
    label_at: tuple[int, int] | None = None


LANES = {
    "user": {"title": "کاربر / مسافر", "sub": "User", "y": 650, "h": 570, "fill": "#EFF6FF", "stroke": "#2563EB"},
    "system": {"title": "سامانه قسطی روو", "sub": "Platform", "y": 1240, "h": 570, "fill": "#FDF2F8", "stroke": "#DB2777"},
    "ops": {"title": "کارشناس مالی و عملیات", "sub": "Review and Operations", "y": 1830, "h": 570, "fill": "#FFFBEB", "stroke": "#B45309"},
    "external": {"title": "درگاه و تامین کننده", "sub": "External Services", "y": 2420, "h": 570, "fill": "#F0FDFA", "stroke": "#0F766E"},
}


PHASES = (
    (3860, 750, "۱", "کشف و انتخاب", "پیدا کردن گزینه مناسب"),
    (3115, 745, "۲", "ساخت سفارش", "اطلاعات و قیمت نهایی"),
    (2360, 755, "۳", "انتخاب روش پرداخت", "نقدی یا اقساطی"),
    (1615, 745, "۴", "مدارک و بررسی", "چک و تصمیم کارشناس"),
    (870, 745, "۵", "تسویه اولیه و صدور", "گیت مالی و رزرو"),
    (120, 750, "۶", "پیگیری پس از خرید", "اسناد و اقساط"),
)


NODES = {
    "start": Node("start", "شروع", "ورود به قسطی روو", "user", "stadium", 4390, 760, 170, 80),
    "discover": Node("discover", "جستجو و انتخاب", "تور، پرواز، هتل، قطار یا اتوبوس", "user", "action", 3980, 730, 330, 105),
    "bookingMode": Node("bookingMode", "خرید مستقیم؟", "یا ثبت استعلام", "system", "decision", 4300, 1290, 240, 150),
    "availability": Node("availability", "قیمت و ظرفیت معتبر؟", "پاسخ فعلی تامین کننده", "system", "decision", 3950, 1540, 240, 150),
    "supplierSearch": Node("supplierSearch", "جستجو در تامین کننده", "قیمت، ظرفیت و قواعد", "external", "external", 4000, 2530, 330, 105),
    "manualQuote": Node("manualQuote", "بررسی استعلام", "قیمت دهی و پیشنهاد", "ops", "manual", 4120, 2020, 300, 105),
    "acceptQuote": Node("acceptQuote", "پیشنهاد پذیرفته شد؟", "", "user", "decision", 3930, 980, 240, 150),

    "traveler": Node("traveler", "اطلاعات مسافر", "اطلاعات تماس و هویتی", "user", "action", 3500, 730, 330, 105),
    "validateTraveler": Node("validateTraveler", "اعتبارسنجی اطلاعات", "کنترل داده و قواعد", "system", "process", 3500, 1300, 300, 105),
    "draftOrder": Node("draftOrder", "سفارش پیش نویس", "Snapshot قیمت و قوانین", "system", "process", 3150, 1540, 310, 105),
    "summary": Node("summary", "خلاصه نهایی سفارش", "قیمت، مسافر و شرایط", "user", "action", 3150, 730, 300, 105),

    "paymentMode": Node("paymentMode", "روش پرداخت؟", "نقدی یا اقساطی", "user", "decision", 2880, 760, 240, 150),
    "cashConfirm": Node("cashConfirm", "تایید پرداخت کامل", "پرداخت نقدی سفارش", "user", "action", 2550, 700, 280, 100),
    "choosePlan": Node("choosePlan", "انتخاب طرح اقساط", "تعداد ماه و پیش پرداخت", "user", "action", 2540, 980, 300, 105),
    "eligibility": Node("eligibility", "واجد شرایط اقساط؟", "محصول، مبلغ و سیاست", "system", "decision", 2860, 1510, 240, 150),
    "cashIntent": Node("cashIntent", "دستور پرداخت نقدی", "مبلغ کامل و کلید یکتا", "system", "process", 2540, 1280, 300, 100),
    "calculate": Node("calculate", "محاسبه اقساط", "۶ درصد ماهانه روی مانده", "system", "process", 2520, 1660, 300, 100),
    "acceptTerms": Node("acceptTerms", "تایید محاسبات و شرایط", "پذیرش آگاهانه", "user", "action", 2240, 980, 300, 100),
    "snapshot": Node("snapshot", "ثبت طرح و Snapshot", "مقادیر مالی تغییرناپذیر", "system", "process", 2200, 1280, 300, 100),
    "cashGateway": Node("cashGateway", "درگاه پرداخت نقدی", "Callback امن و idempotent", "external", "external", 2550, 2490, 300, 100),
    "cashSuccess": Node("cashSuccess", "پرداخت موفق؟", "", "external", "decision", 2460, 2720, 240, 150),

    "uploadDocs": Node("uploadDocs", "بارگذاری چک و مدارک", "نسخه قابل بررسی", "user", "document", 2040, 700, 300, 105),
    "validateDocs": Node("validateDocs", "مدارک معتبرند؟", "نوع، حجم و کامل بودن", "system", "decision", 1950, 1290, 240, 150),
    "correctDocs": Node("correctDocs", "اصلاح و بارگذاری مجدد", "طبق دلیل اعلام شده", "user", "action", 1680, 980, 300, 100),
    "submitReview": Node("submitReview", "ارسال برای بررسی", "ثبت دور و شواهد ثابت", "system", "process", 1680, 1540, 300, 100),
    "manualReview": Node("manualReview", "بررسی دستی پرونده", "کنترل چک و اطلاعات", "ops", "manual", 2040, 2020, 300, 105),
    "reviewDecision": Node("reviewDecision", "نتیجه بررسی؟", "تایید، اصلاح یا رد", "ops", "decision", 1680, 2160, 240, 150),
    "rejected": Node("rejected", "درخواست رد شد", "شروع مجدد در صورت مجاز", "user", "stadium", 1680, 700, 260, 85, "error"),

    "revalidate": Node("revalidate", "قیمت و ظرفیت هنوز معتبر؟", "کنترل مجدد پس از بررسی", "system", "decision", 1470, 1300, 240, 150),
    "providerRecheck": Node("providerRecheck", "استعلام مجدد تامین کننده", "بدون فرض Hold بلندمدت", "external", "external", 1530, 2490, 300, 100),
    "offerChanged": Node("offerChanged", "پیشنهاد جدید یا لغو", "طرح قبلی تغییر نمی کند", "user", "action", 1350, 980, 260, 100, "warning"),
    "downDecision": Node("downDecision", "پیش پرداخت دارد؟", "D بیشتر از صفر", "system", "decision", 1200, 1520, 240, 150),
    "payDown": Node("payDown", "پرداخت پیش پرداخت", "پس از تایید پرونده", "user", "action", 1200, 700, 280, 100),
    "downGateway": Node("downGateway", "درگاه پیش پرداخت", "تلاش امن تا مهلت", "external", "external", 1200, 2490, 300, 100),
    "downSuccess": Node("downSuccess", "پرداخت موفق؟", "", "external", "decision", 930, 2720, 230, 150),
    "retryDown": Node("retryDown", "تلاش مجدد؟", "تا مهلت مصوب", "user", "decision", 900, 980, 240, 150),
    "expired": Node("expired", "لغو یا منقضی", "آزادسازی و جبران طبق سیاست", "user", "stadium", 900, 700, 250, 85, "error"),
    "issuanceGate": Node("issuanceGate", "گیت مجوز صدور", "کنترل شروط و جلوگیری از تکرار", "system", "process", 900, 1300, 280, 100, "success"),

    "supplierFinalize": Node("supplierFinalize", "نهایی سازی نزد تامین کننده", "رزرو و تایید نهایی", "external", "external", 620, 2490, 300, 100),
    "supplierSuccess": Node("supplierSuccess", "رزرو موفق؟", "", "external", "decision", 350, 2720, 230, 150),
    "manualRecovery": Node("manualRecovery", "پیگیری عملیاتی", "تلاش مجدد، جایگزین یا استرداد", "ops", "manual", 620, 2020, 300, 105, "warning"),
    "issueDocs": Node("issueDocs", "صدور بلیت یا واچر", "ثبت سند و اعلان", "system", "process", 620, 1280, 280, 100, "success"),
    "receiveDocs": Node("receiveDocs", "دریافت اسناد در پنل", "بلیت، واچر و برنامه پرداخت", "user", "document", 620, 700, 280, 100, "success"),
    "isInstallment": Node("isInstallment", "خرید اقساطی؟", "", "system", "decision", 350, 1510, 230, 150),
    "activateSchedule": Node("activateSchedule", "فعال سازی برنامه اقساط", "سررسیدها و مانده", "system", "process", 120, 1280, 260, 100),
    "manageInstallments": Node("manageInstallments", "مشاهده و پرداخت اقساط", "چرخه تا تسویه کامل", "user", "subroutine", 300, 980, 280, 100),
    "installmentGateway": Node("installmentGateway", "پرداخت یا ثبت وصول قسط", "نتیجه موفق یا معوق", "external", "external", 120, 2490, 260, 100),
    "arrearsFollowup": Node("arrearsFollowup", "پیگیری قسط معوق", "مالی، اعلان و CRM", "ops", "manual", 250, 2020, 280, 105, "warning"),
    "successEnd": Node("successEnd", "پایان موفق", "نقدی یا تسویه کامل", "user", "stadium", 120, 700, 180, 80, "success"),
}


EDGES = (
    Edge("start", "discover"),
    Edge("discover", "bookingMode", source_port="bottom", target_port="top", via=((4145, 1210), (4420, 1210))),
    Edge("bookingMode", "supplierSearch", "خرید مستقیم", "bottom", "top", ((4420, 2440), (4165, 2440)), label_at=(4290, 2440)),
    Edge("bookingMode", "manualQuote", "استعلام", "bottom", "top", ((4420, 1930), (4270, 1930)), label_at=(4350, 1930)),
    Edge("manualQuote", "acceptQuote", source_port="top", target_port="bottom", via=((4270, 1900), (4050, 1900), (4050, 1150))),
    Edge("acceptQuote", "availability", "بله", "left", "right", ((3890, 1055), (3890, 1615)), label_at=(3890, 1330)),
    Edge("acceptQuote", "discover", "خیر", "right", "bottom", ((4350, 1055), (4350, 870), (4145, 870)), "retry", (4350, 920)),
    Edge("supplierSearch", "availability", source_port="top", target_port="bottom", via=((4165, 2380), (4070, 2380))),
    Edge("availability", "traveler", "بله", "left", "right", ((3840, 1615), (3840, 782)), label_at=(3840, 1190)),
    Edge("availability", "discover", "خیر؛ انتخاب مجدد", "right", "bottom", ((4350, 1615), (4350, 880), (4145, 880)), "retry", (4350, 1450)),
    Edge("traveler", "validateTraveler", source_port="bottom", target_port="top"),
    Edge("validateTraveler", "draftOrder", "معتبر", "left", "right", ((3470, 1352), (3470, 1592)), label_at=(3470, 1470)),
    Edge("validateTraveler", "traveler", "اصلاح", "right", "bottom", ((3840, 1352), (3840, 700), (3665, 700)), "retry", (3840, 1040)),
    Edge("draftOrder", "summary", source_port="top", target_port="bottom"),
    Edge("summary", "paymentMode"),
    Edge("paymentMode", "cashConfirm", "نقدی", "left", "right", label_at=(2845, 730)),
    Edge("paymentMode", "eligibility", "اقساطی", "bottom", "top", label_at=(3000, 1390)),
    Edge("eligibility", "cashConfirm", "خیر؛ فقط نقدی", "right", "bottom", ((3130, 1585), (3130, 650), (2690, 650)), "retry", (3130, 1050)),
    Edge("eligibility", "choosePlan", "بله", "left", "right", ((2820, 1585), (2820, 1032)), label_at=(2820, 1320)),
    Edge("cashConfirm", "cashIntent", source_port="bottom", target_port="top"),
    Edge("cashIntent", "cashGateway", source_port="bottom", target_port="top"),
    Edge("cashGateway", "cashSuccess", source_port="bottom", target_port="top"),
    Edge("cashSuccess", "cashConfirm", "ناموفق؛ تلاش مجدد", "right", "bottom", ((2800, 2795), (2800, 640), (2690, 640)), "retry", (2800, 2090)),
    Edge("cashSuccess", "issuanceGate", "موفق", "top", "bottom", ((2580, 2420), (1040, 2420)), "critical", (1800, 2420)),
    Edge("choosePlan", "calculate", source_port="bottom", target_port="top"),
    Edge("calculate", "acceptTerms", source_port="left", target_port="right", via=((2470, 1710), (2470, 1030)), label_at=(2470, 1410)),
    Edge("acceptTerms", "snapshot", source_port="bottom", target_port="top"),
    Edge("snapshot", "uploadDocs", source_port="left", target_port="right", via=((2150, 1330), (2150, 752)), label_at=(2150, 1110)),
    Edge("uploadDocs", "validateDocs", source_port="bottom", target_port="top"),
    Edge("validateDocs", "correctDocs", "خیر", "left", "right", ((1940, 1365), (1940, 1030)), "retry", (1940, 1190)),
    Edge("correctDocs", "uploadDocs", "نسخه جدید", "right", "bottom", ((2020, 1030), (2020, 850), (2190, 850)), "retry", (2020, 900)),
    Edge("validateDocs", "submitReview", "بله", "left", "right", ((1940, 1365), (1940, 1590)), label_at=(1940, 1480)),
    Edge("submitReview", "manualReview", source_port="bottom", target_port="top", via=((1830, 1920), (2190, 1920))),
    Edge("manualReview", "reviewDecision"),
    Edge("reviewDecision", "correctDocs", "اصلاح", "top", "bottom", ((1800, 2110), (1830, 2110), (1830, 1080)), "retry", (1830, 1890)),
    Edge("reviewDecision", "rejected", "رد", "top", "bottom", ((1700, 2110), (1700, 830), (1810, 830)), "error", (1700, 1750)),
    Edge("reviewDecision", "providerRecheck", "تایید", "bottom", "top", ((1800, 2350), (1680, 2350)), "critical", (1740, 2350)),
    Edge("providerRecheck", "revalidate", source_port="top", target_port="bottom"),
    Edge("revalidate", "offerChanged", "خیر", "top", "bottom", label_at=(1590, 1200)),
    Edge("offerChanged", "choosePlan", "طرح جدید", "right", "left", ((1640, 1030), (1640, 1180), (2500, 1180), (2500, 1032)), "retry", (2070, 1180)),
    Edge("revalidate", "downDecision", "بله", "left", "right", ((1430, 1375), (1430, 1595)), label_at=(1430, 1480)),
    Edge("downDecision", "issuanceGate", "خیر؛ تمام اقساطی", "left", "right", ((1160, 1595), (1160, 1350)), "critical", (1160, 1470)),
    Edge("downDecision", "payDown", "بله", "top", "bottom", label_at=(1320, 1120)),
    Edge("payDown", "downGateway", source_port="bottom", target_port="top"),
    Edge("downGateway", "downSuccess", source_port="bottom", target_port="top"),
    Edge("downSuccess", "issuanceGate", "موفق", "top", "bottom", ((1045, 2420), (1040, 2420)), "critical", (1100, 2420)),
    Edge("downSuccess", "retryDown", "ناموفق", "top", "bottom", ((900, 2680), (1020, 2680), (1020, 1130)), "retry", (1020, 1940)),
    Edge("retryDown", "downGateway", "بله", "bottom", "top", ((1020, 1180), (1120, 1180), (1120, 2440), (1350, 2440)), "retry", (1120, 1810)),
    Edge("retryDown", "expired", "خیر", "top", "bottom", label_at=(1020, 900), style="error"),
    Edge("issuanceGate", "supplierFinalize", source_port="bottom", target_port="top", via=((1040, 2380), (770, 2380))),
    Edge("supplierFinalize", "supplierSuccess", source_port="bottom", target_port="top"),
    Edge("supplierSuccess", "issueDocs", "بله", "top", "bottom", ((465, 2380), (760, 2380)), "critical", (610, 2380)),
    Edge("supplierSuccess", "manualRecovery", "خیر", "top", "bottom", ((330, 2670), (330, 1970), (770, 1970)), "error", (330, 2330)),
    Edge("manualRecovery", "supplierFinalize", "تلاش مجدد / جبران", "bottom", "top", ((770, 2380),), "retry", (770, 2320)),
    Edge("issueDocs", "receiveDocs", source_port="top", target_port="bottom"),
    Edge("receiveDocs", "isInstallment", source_port="bottom", target_port="top", via=((760, 1180), (465, 1180))),
    Edge("isInstallment", "successEnd", "خیر", "top", "bottom", ((465, 1420), (210, 1420)), "critical", (330, 1420)),
    Edge("isInstallment", "activateSchedule", "بله", "left", "right", ((330, 1585), (330, 1330)), label_at=(330, 1460)),
    Edge("activateSchedule", "manageInstallments", source_port="top", target_port="bottom", via=((250, 1200), (440, 1200))),
    Edge("manageInstallments", "installmentGateway", source_port="bottom", target_port="top", via=((440, 2380), (250, 2380))),
    Edge("installmentGateway", "manageInstallments", "ثبت وصول / قسط بعدی", "right", "left", ((420, 2540), (560, 2540), (560, 1030)), "retry", (560, 1800)),
    Edge("installmentGateway", "arrearsFollowup", "ناموفق یا معوق", "top", "bottom", ((250, 2440), (390, 2440)), "error", (390, 2340)),
    Edge("arrearsFollowup", "manageInstallments", "پیگیری", "top", "bottom", ((390, 1960), (440, 1960)), "retry", (390, 1900)),
    Edge("manageInstallments", "successEnd", "پس از تسویه کامل", "top", "bottom", ((440, 930), (210, 930)), "critical", (325, 930)),
)


COLORS = {
    "user": ("#DBEAFE", "#2563EB"),
    "system": ("#FCE7F3", "#DB2777"),
    "ops": ("#FFEDD5", "#C2410C"),
    "external": ("#CCFBF1", "#0F766E"),
    "decision": ("#FEF3C7", "#D97706"),
    "success": ("#DCFCE7", "#16A34A"),
    "error": ("#FEE2E2", "#DC2626"),
    "warning": ("#FFF7ED", "#EA580C"),
}


def node_color(node: Node) -> tuple[str, str]:
    if node.tone in {"success", "error", "warning"}:
        return COLORS[node.tone]
    if node.shape == "decision":
        return COLORS["decision"]
    return COLORS[node.lane]


def port(node: Node, side: str) -> tuple[float, float]:
    if side == "left":
        return node.x, node.y + node.h / 2
    if side == "right":
        return node.x + node.w, node.y + node.h / 2
    if side == "top":
        return node.x + node.w / 2, node.y
    return node.x + node.w / 2, node.y + node.h


def path(points: list[tuple[float, float]]) -> str:
    return "M " + " L ".join(f"{x:.0f} {y:.0f}" for x, y in points)


def shape_svg(node: Node) -> str:
    fill, stroke = node_color(node)
    x, y, w, h = node.x, node.y, node.w, node.h
    common = f'fill="{fill}" stroke="{stroke}" stroke-width="3"'
    if node.shape == "decision":
        return f'<path d="M {x+w/2} {y} L {x+w} {y+h/2} L {x+w/2} {y+h} L {x} {y+h/2} Z" {common}/>'
    if node.shape == "manual":
        return f'<path d="M {x+22} {y} H {x+w-22} L {x+w} {y+h} H {x} Z" {common}/>'
    if node.shape == "external":
        return f'<path d="M {x+24} {y} H {x+w-24} L {x+w} {y+h/2} L {x+w-24} {y+h} H {x+24} L {x} {y+h/2} Z" {common}/>'
    if node.shape == "document":
        return f'<path d="M {x} {y+12} Q {x} {y} {x+12} {y} H {x+w-34} L {x+w} {y+34} V {y+h-12} Q {x+w-30} {y+h+5} {x+w-60} {y+h-8} Q {x+w-90} {y+h-21} {x+w-120} {y+h-8} Q {x+w-150} {y+h+5} {x+w-180} {y+h-8} Q {x+w-210} {y+h-21} {x+w-240} {y+h-8} Q {x+w-270} {y+h+5} {x} {y+h-8} Z" {common}/>'
    if node.shape == "stadium":
        return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h/2}" {common}/>'
    if node.shape == "subroutine":
        return f'<g><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="16" {common}/><line x1="{x+18}" y1="{y}" x2="{x+18}" y2="{y+h}" stroke="{stroke}" stroke-width="3"/><line x1="{x+w-18}" y1="{y}" x2="{x+w-18}" y2="{y+h}" stroke="{stroke}" stroke-width="3"/></g>'
    radius = 20 if node.shape == "action" else 11
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" {common}/>'


def render_node(node: Node) -> list[str]:
    fill, stroke = node_color(node)
    cx = node.x + node.w / 2
    title_y = node.y + node.h / 2 - (8 if node.subtitle else -6)
    out = [f'<g filter="url(#shadow)">{shape_svg(node)}']
    out.append(f'<text x="{cx:.0f}" y="{title_y:.0f}" text-anchor="middle" font-size="22" font-weight="800" fill="#0F172A">{escape(node.title)}</text>')
    if node.subtitle:
        out.append(f'<text x="{cx:.0f}" y="{title_y+29:.0f}" text-anchor="middle" font-size="15" fill="#475569">{escape(node.subtitle)}</text>')
    out.append('</g>')
    return out


def make_svg() -> str:
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
        '<defs>',
        '<filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#0F172A" flood-opacity="0.10"/></filter>',
        '<marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#475569"/></marker>',
        '<style><![CDATA[text{font-family:"Vazirmatn","Tahoma","Segoe UI",sans-serif}.small{font-size:15px;fill:#64748B}.edge{font-size:15px;font-weight:700;fill:#334155}.laneTitle{font-size:27px;font-weight:900}.phaseTitle{font-size:24px;font-weight:900}.phaseSub{font-size:15px;fill:#64748B}.note{font-size:18px;fill:#334155}]]></style>',
        '</defs>',
        '<rect width="100%" height="100%" fill="#F8FAFC"/>',
        '<rect x="120" y="28" width="4490" height="172" rx="28" fill="#062B67"/>',
        '<text x="4500" y="92" text-anchor="end" font-size="42" font-weight="900" fill="#FFFFFF">مسیر کاربر و فرایند خرید قسطی روو</text>',
        '<text x="4500" y="142" text-anchor="end" font-size="20" fill="#BFDBFE">User Flow + Flowchart — خرید نقدی، خرید اقساطی، بررسی چک و صدور</text>',
        '<rect x="120" y="220" width="4490" height="330" rx="25" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>',
    ]

    phase_colors = ["#E0F2FE", "#EDE9FE", "#FCE7F3", "#FFF7ED", "#ECFDF5", "#F3E8FF"]
    for idx, (x, width, no, title, goal) in enumerate(PHASES):
        out.append(f'<rect x="{x+8}" y="245" width="{width-16}" height="280" rx="22" fill="{phase_colors[idx]}" stroke="#CBD5E1"/>')
        out.append(f'<circle cx="{x+width-54}" cy="295" r="25" fill="#062B67"/>')
        out.append(f'<text x="{x+width-54}" y="304" text-anchor="middle" font-size="20" font-weight="900" fill="#FFFFFF">{no}</text>')
        out.append(f'<text x="{x+width-42}" y="370" text-anchor="end" class="phaseTitle">{escape(title)}</text>')
        out.append(f'<text x="{x+width-42}" y="408" text-anchor="end" class="phaseSub">{escape(goal)}</text>')
        if x > 120:
            out.append(f'<path d="M {x+32} 455 L {x+5} 455" stroke="#64748B" stroke-width="3" marker-end="url(#arrow)"/>')

    for key, lane in LANES.items():
        out.append(f'<rect x="120" y="{lane["y"]}" width="4490" height="{lane["h"]}" fill="{lane["fill"]}" stroke="{lane["stroke"]}" stroke-width="2"/>')
        out.append(f'<rect x="4640" y="{lane["y"]}" width="440" height="{lane["h"]}" rx="24" fill="{lane["stroke"]}"/>')
        cy = lane["y"] + lane["h"] / 2
        out.append(f'<text x="4860" y="{cy-8:.0f}" text-anchor="middle" class="laneTitle" fill="#FFFFFF">{escape(lane["title"])}</text>')
        out.append(f'<text x="4860" y="{cy+27:.0f}" text-anchor="middle" font-size="17" fill="#FFFFFF" opacity="0.86">{escape(lane["sub"])}</text>')

    for x, _, _, _, _ in PHASES[:-1]:
        out.append(f'<line x1="{x}" y1="650" x2="{x}" y2="2990" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="8 9"/>')

    for edge in EDGES:
        source = NODES[edge.source]
        target = NODES[edge.target]
        points = [port(source, edge.source_port), *edge.via, port(target, edge.target_port)]
        style = {
            "normal": ("#475569", "", 3),
            "critical": ("#062B67", "", 4),
            "retry": ("#D97706", ' stroke-dasharray="10 8"', 3),
            "error": ("#DC2626", ' stroke-dasharray="10 8"', 3),
        }[edge.style]
        out.append(f'<path d="{path(points)}" fill="none" stroke="{style[0]}" stroke-width="{style[2]}"{style[1]} stroke-linecap="round" stroke-linejoin="round" marker-end="url(#arrow)"/>')
        if edge.label:
            lx, ly = edge.label_at if edge.label_at else points[len(points)//2]
            lw = max(62, len(edge.label) * 8 + 20)
            out.append(f'<rect x="{lx-lw/2:.0f}" y="{ly-20:.0f}" width="{lw}" height="27" rx="9" fill="#FFFFFF" stroke="#E2E8F0"/>')
            out.append(f'<text x="{lx}" y="{ly-2}" text-anchor="middle" class="edge">{escape(edge.label)}</text>')

    for node in NODES.values():
        out.extend(render_node(node))

    # Status rail: the compact state-machine view that complements the swimlane flow.
    out.append('<rect x="120" y="3050" width="4960" height="185" rx="22" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>')
    out.append('<text x="5030" y="3092" text-anchor="end" font-size="21" font-weight="900" fill="#062B67">ریل وضعیت سفارش اقساطی</text>')
    statuses = [
        ("پیش نویس", "#E2E8F0"), ("در انتظار مدارک", "#DBEAFE"), ("در انتظار بررسی", "#FEF3C7"),
        ("نیازمند اصلاح", "#FFEDD5"), ("تایید شده", "#DCFCE7"), ("انتظار پیش پرداخت", "#FCE7F3"),
        ("آماده صدور", "#D1FAE5"), ("اقساط فعال", "#EDE9FE"), ("تسویه کامل", "#BBF7D0"),
    ]
    sx = 4540
    for idx, (label, fill) in enumerate(statuses):
        sw = 455 if idx < 8 else 360
        out.append(f'<rect x="{sx-sw}" y="3120" width="{sw-22}" height="70" rx="35" fill="{fill}" stroke="#94A3B8"/>')
        out.append(f'<text x="{sx-sw/2-11:.0f}" y="3164" text-anchor="middle" font-size="17" font-weight="800">{escape(label)}</text>')
        if idx < len(statuses)-1:
            out.append(f'<path d="M {sx-sw-4} 3155 L {sx-sw-24} 3155" stroke="#64748B" stroke-width="3" marker-end="url(#arrow)"/>')
        sx -= sw

    out.extend([
        '<rect x="120" y="3270" width="1650" height="260" rx="22" fill="#FFFFFF" stroke="#F1115B" stroke-width="2"/>',
        '<text x="1725" y="3315" text-anchor="end" font-size="22" font-weight="900" fill="#BE123C">قاعده محاسبه اقساط</text>',
        '<text x="945" y="3370" text-anchor="middle" font-size="22" font-weight="800" fill="#062B67">F = (P − D) × 0.06 × N</text>',
        '<text x="1725" y="3415" text-anchor="end" class="note">کارمزد ساده و غیرمرکب روی مانده پس از پیش پرداخت</text>',
        '<text x="1725" y="3455" text-anchor="end" class="note">طرح تمام اقساطی: D = 0</text>',
        '<text x="1725" y="3495" text-anchor="end" class="note">طرح ترکیبی: 0 &lt; D &lt; P</text>',

        '<rect x="1800" y="3270" width="1630" height="260" rx="22" fill="#FFFFFF" stroke="#B45309" stroke-width="2"/>',
        '<text x="3385" y="3315" text-anchor="end" font-size="22" font-weight="900" fill="#92400E">قاعده مجوز صدور</text>',
        '<text x="3385" y="3360" text-anchor="end" class="note">نقدی: تسویه کامل موفق</text>',
        '<text x="3385" y="3400" text-anchor="end" class="note">تمام اقساطی: تایید نهایی مدارک و D = 0</text>',
        '<text x="3385" y="3440" text-anchor="end" class="note">ترکیبی: تایید مدارک به علاوه پیش پرداخت موفق</text>',
        '<text x="3385" y="3480" text-anchor="end" class="note">مجوز و Callbackها باید idempotent باشند</text>',

        '<rect x="3460" y="3270" width="1620" height="260" rx="22" fill="#FFFFFF" stroke="#2563EB" stroke-width="2"/>',
        '<text x="5035" y="3315" text-anchor="end" font-size="22" font-weight="900" fill="#1D4ED8">فرض ها و تصمیم های باز</text>',
        '<text x="5035" y="3360" text-anchor="end" class="note">مدت Hold قیمت و ظرفیت هنوز تعیین نشده است</text>',
        '<text x="5035" y="3400" text-anchor="end" class="note">تعداد چک، مهلت اصلاح و پرداخت تابع سیاست مصوب است</text>',
        '<text x="5035" y="3440" text-anchor="end" class="note">هر تغییر وضعیت مهم: اعلان، CRM و Audit Event</text>',
        '<text x="5035" y="3480" text-anchor="end" class="note">خطای تامین کننده پس از پرداخت به عملیات و جبران می رود</text>',

        '<text x="120" y="3595" font-size="15" fill="#94A3B8">Derived from approved Ghestiroo PRD — User Flow / Flowchart v1 — 2026-09-21</text>',
        '</svg>',
    ])
    return "\n".join(out)


def make_mermaid() -> str:
    return """flowchart RL
    start([شروع]) --> discover[جستجو و انتخاب محصول]
    discover --> bookingMode{خرید مستقیم؟}
    bookingMode -->|بله| supplierSearch[استعلام قیمت و ظرفیت]
    bookingMode -->|خیر| manualQuote[/بررسی استعلام/]
    manualQuote --> acceptQuote{پیشنهاد پذیرفته شد؟}
    acceptQuote -->|خیر| discover
    acceptQuote -->|بله| availability{قیمت و ظرفیت معتبر؟}
    supplierSearch --> availability
    availability -->|خیر| discover
    availability -->|بله| traveler[ثبت اطلاعات مسافر]
    traveler --> validateTraveler{اطلاعات معتبر؟}
    validateTraveler -->|خیر| traveler
    validateTraveler -->|بله| summary[خلاصه نهایی سفارش]
    summary --> paymentMode{روش پرداخت؟}

    paymentMode -->|نقدی| cashIntent[دستور پرداخت کامل]
    cashIntent --> cashGateway[[درگاه پرداخت]]
    cashGateway --> cashSuccess{موفق؟}
    cashSuccess -->|خیر| cashIntent
    cashSuccess -->|بله| issuanceGate[گیت مجوز صدور]

    paymentMode -->|اقساطی| eligibility{واجد شرایط؟}
    eligibility -->|خیر| paymentMode
    eligibility -->|بله| choosePlan[انتخاب ماه و پیش پرداخت]
    choosePlan --> calculate[محاسبه اقساط ۶ درصدی]
    calculate --> acceptTerms{پذیرش شرایط؟}
    acceptTerms -->|خیر| choosePlan
    acceptTerms -->|بله| snapshot[ثبت Snapshot مالی]
    snapshot --> uploadDocs[بارگذاری چک و مدارک]
    uploadDocs --> validateDocs{مدارک معتبرند؟}
    validateDocs -->|خیر| uploadDocs
    validateDocs -->|بله| manualReview[/بررسی دستی/]
    manualReview --> reviewDecision{نتیجه بررسی؟}
    reviewDecision -->|اصلاح| uploadDocs
    reviewDecision -->|رد| rejected([درخواست رد شد])
    reviewDecision -->|تایید| revalidate{قیمت و ظرفیت معتبر؟}
    revalidate -->|خیر| choosePlan
    revalidate -->|بله| downDecision{پیش پرداخت دارد؟}
    downDecision -->|خیر| issuanceGate
    downDecision -->|بله| downGateway[[درگاه پیش پرداخت]]
    downGateway --> downSuccess{موفق؟}
    downSuccess -->|خیر| downGateway
    downSuccess -->|بله| issuanceGate

    issuanceGate --> supplierFinalize[[نهایی سازی تامین کننده]]
    supplierFinalize --> supplierSuccess{رزرو موفق؟}
    supplierSuccess -->|خیر| manualRecovery[/پیگیری عملیاتی/]
    manualRecovery -.-> supplierFinalize
    supplierSuccess -->|بله| issueDocs[صدور بلیت یا واچر]
    issueDocs --> receiveDocs[نمایش اسناد در پنل]
    receiveDocs --> isInstallment{خرید اقساطی؟}
    isInstallment -->|خیر| successEnd([پایان موفق])
    isInstallment -->|بله| schedule[[چرخه اقساط تا تسویه]]
    schedule --> successEnd

    style issuanceGate fill:#DCFCE7,stroke:#16A34A
    style issueDocs fill:#DCFCE7,stroke:#16A34A
    style successEnd fill:#DCFCE7,stroke:#16A34A
    style rejected fill:#FEE2E2,stroke:#DC2626
    style manualReview fill:#FFEDD5,stroke:#C2410C
    style manualRecovery fill:#FFEDD5,stroke:#C2410C
"""


def main() -> None:
    OUT_SVG.write_text(make_svg(), encoding="utf-8")
    OUT_MMD.write_text(make_mermaid(), encoding="utf-8")
    print("User Flow SVG and Mermaid source created")


if __name__ == "__main__":
    main()
