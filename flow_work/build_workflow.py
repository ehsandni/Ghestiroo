from __future__ import annotations

from pathlib import Path
from html import escape

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(r"C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo")
WORK = ROOT / "flow_work"
WORK.mkdir(parents=True, exist_ok=True)
DOCX_OUT = ROOT / "Workflow_قسطی_روو.docx"
SVG_OUT = ROOT / "Workflow_قسطی_روو.svg"
MMD_OUT = ROOT / "Workflow_قسطی_روو.mmd"
DIAGRAM_PNG = ROOT / "Workflow_قسطی_روو.png"


NAVY = "12366B"
BLUE = "2563EB"
PINK = "DB2777"
ORANGE = "C2410C"
TEAL = "0F766E"
GREEN = "15803D"
RED = "B91C1C"
GRAY = "D9E1EA"
PALE = "F5F8FC"


def set_rtl(paragraph):
    ppr = paragraph._p.get_or_add_pPr()
    bidi = ppr.find(qn("w:bidi"))
    if bidi is None:
        bidi = OxmlElement("w:bidi")
        ppr.append(bidi)
    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT


def set_run_font(run, name="Tahoma", size=10.5, bold=False, color="000000"):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:ascii"), name)
    run._element.get_or_add_rPr().rFonts.set(qn("w:hAnsi"), name)
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    run.font.color.rgb = RGBColor.from_string(color)


def set_cell_shading(cell, fill):
    tcpr = cell._tc.get_or_add_tcPr()
    shd = tcpr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tcpr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_borders(cell, color=GRAY, size="6"):
    tcpr = cell._tc.get_or_add_tcPr()
    borders = tcpr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tcpr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = "w:" + edge
        el = borders.find(qn(tag))
        if el is None:
            el = OxmlElement(tag)
            borders.append(el)
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), size)
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)


def set_cell_margins(cell, top=100, start=120, bottom=100, end=120):
    tc = cell._tc
    tcpr = tc.get_or_add_tcPr()
    tc_mar = tcpr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tcpr.append(tc_mar)
    for m, v in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn("w:" + m))
        if node is None:
            node = OxmlElement("w:" + m)
            tc_mar.append(node)
        node.set(qn("w:w"), str(v))
        node.set(qn("w:type"), "dxa")


def set_cell_text(cell, text, bold=False, color="000000", size=9.3, align=WD_ALIGN_PARAGRAPH.RIGHT):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = align
    set_rtl(p)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.05
    run = p.add_run(str(text))
    set_run_font(run, size=size, bold=bold, color=color)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)


def add_table(doc, headers, rows, widths=None, header_fill=NAVY, font_size=8.8):
    table = doc.add_table(rows=1, cols=len(headers))
    table.autofit = False
    if widths:
        for row in table.rows:
            for idx, width in enumerate(widths):
                row.cells[idx].width = Inches(width)
    for i, h in enumerate(headers):
        c = table.rows[0].cells[i]
        set_cell_shading(c, header_fill)
        set_cell_borders(c)
        set_cell_text(c, h, bold=True, color="FFFFFF", size=font_size)
    for ridx, row in enumerate(rows):
        cells = table.add_row().cells
        for i, val in enumerate(row):
            if widths:
                cells[i].width = Inches(widths[i])
            set_cell_borders(cells[i])
            set_cell_shading(cells[i], "FFFFFF" if ridx % 2 == 0 else "F3F6FA")
            set_cell_text(cells[i], val, size=font_size)
    table.rows[0]._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return table


def add_para(doc, text="", bold_prefix=None, size=10.5, color="000000", space_after=5):
    p = doc.add_paragraph()
    set_rtl(p)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix and text.startswith(bold_prefix):
        r1 = p.add_run(bold_prefix)
        set_run_font(r1, size=size, bold=True, color=NAVY)
        r2 = p.add_run(text[len(bold_prefix):])
        set_run_font(r2, size=size, color=color)
    else:
        r = p.add_run(text)
        set_run_font(r, size=size, color=color)
    return p


def add_bullets(doc, items, size=10):
    for item in items:
        p = doc.add_paragraph()
        set_rtl(p)
        p.paragraph_format.left_indent = Inches(0.12)
        p.paragraph_format.right_indent = Inches(0.12)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 1.1
        r = p.add_run("• " + item)
        set_run_font(r, size=size)


def add_heading(doc, text, level=1):
    p = doc.add_paragraph(style=f"Heading {level}")
    set_rtl(p)
    p.paragraph_format.space_before = Pt(12 if level == 1 else 7)
    p.paragraph_format.space_after = Pt(5)
    r = p.add_run(text)
    set_run_font(r, size=15 if level == 1 else 12, bold=True, color="000000")
    return p


def add_label(doc, text, fill="EAF2FF"):
    p = doc.add_paragraph()
    set_rtl(p)
    p.paragraph_format.space_before = Pt(5)
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(text)
    set_run_font(r, size=10, bold=True, color=NAVY)
    r.font.highlight_color = None
    return p


def make_svg():
    W, H = 4200, 2460
    lanes = [
        ("کاربر", "User", 410, 450, "EFF6FF", BLUE),
        ("سامانه", "Platform", 880, 450, "FDF2F8", PINK),
        ("عملیات", "Review & Ops", 1350, 450, "FFFBEB", ORANGE),
        ("درگاه", "External", 1820, 450, "F0FDFA", TEAL),
    ]
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
        '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#526174"/></marker></defs>',
        '<rect width="100%" height="100%" fill="#F7F9FC"/>',
        '<rect x="55" y="45" width="4090" height="250" rx="22" fill="#12366B"/>',
        '<text x="2100" y="145" text-anchor="middle" font-family="Tahoma,Arial" font-size="52" font-weight="700" fill="#FFFFFF">Workflow عملیاتی قسطی روو</text>',
        '<text x="2100" y="210" text-anchor="middle" font-family="Tahoma,Arial" font-size="25" fill="#DCE8FA">جریان کنترل‌شده از کشف خدمت تا رزرو، بررسی چک، صدور و تسویه</text>',
    ]
    for title, sub, y, h, fill, stroke in lanes:
        parts.append(f'<rect x="55" y="{y}" width="4090" height="{h}" rx="12" fill="#{fill}" stroke="#{stroke}" stroke-width="3"/>')
        parts.append(f'<rect x="55" y="{y}" width="260" height="{h}" rx="12" fill="#{stroke}"/>')
        parts.append(f'<text x="185" y="{y+205}" text-anchor="middle" font-family="Tahoma,Arial" font-size="26" font-weight="700" fill="#FFFFFF">{escape(title)}</text>')
        parts.append(f'<text x="185" y="{y+245}" text-anchor="middle" font-family="Tahoma,Arial" font-size="20" fill="#EAF3FF">{escape(sub)}</text>')
    # Stage markers across the chart, right-to-left.
    stages = [(3720, "۱", "انتخاب خدمت"), (3220, "۲", "ساخت سفارش"), (2720, "۳", "روش پرداخت"), (2220, "۴", "مدارک و بررسی"), (1720, "۵", "پیش پرداخت / گیت"), (1220, "۶", "رزرو و صدور"), (720, "۷", "پنل و اقساط"), (260, "۸", "پشتیبانی")]
    for x, no, title in stages:
        parts.append(f'<circle cx="{x}" cy="340" r="25" fill="#12366B"/><text x="{x}" y="350" text-anchor="middle" font-family="Tahoma,Arial" font-size="24" fill="#FFFFFF">{no}</text>')
        parts.append(f'<text x="{x}" y="385" text-anchor="middle" font-family="Tahoma,Arial" font-size="22" font-weight="700" fill="#12366B" direction="rtl">{escape(title)}</text>')
    # Nodes (x, y, w, h, label, lane stroke, shape)
    nodes = [
        (3740, 560, 290, 95, "جستجو و انتخاب", BLUE, "rect"),
        (3260, 560, 290, 95, "اطلاعات مسافر", BLUE, "rect"),
        (2780, 560, 300, 95, "خلاصه سفارش", BLUE, "rect"),
        (2290, 560, 300, 95, "انتخاب نقدی / اقساطی", BLUE, "decision"),
        (1800, 560, 300, 95, "طرح، ماه و پیش پرداخت", BLUE, "rect"),
        (1320, 560, 300, 95, "اسناد صادرشده", GREEN, "rect"),
        (820, 560, 300, 95, "پنل مشتری", BLUE, "rect"),
        (310, 560, 290, 95, "تیکت / چت", BLUE, "rect"),
        (3710, 1015, 330, 95, "اعتبارسنجی و Snapshot", PINK, "rect"),
        (3200, 1015, 300, 95, "واجد شرایط؟", PINK, "decision"),
        (2700, 1015, 350, 95, "محاسبه P,D,A,n,r,F,I,T", PINK, "rect"),
        (2220, 1015, 340, 95, "بارگذاری چک و مدارک", PINK, "doc"),
        (1720, 1015, 340, 95, "ارسال برای بررسی", PINK, "rect"),
        (1220, 1015, 340, 95, "گیت مجوز صدور", GREEN, "rect"),
        (720, 1015, 340, 95, "برنامه اقساط", PINK, "rect"),
        (250, 1015, 300, 95, "اعلان و CRM", PINK, "rect"),
        (2150, 1480, 320, 95, "بررسی دستی چک", ORANGE, "manual"),
        (1600, 1480, 300, 95, "تصمیم؟", ORANGE, "decision"),
        (1040, 1480, 320, 95, "اعلان اصلاح / رد", ORANGE, "manual"),
        (430, 1480, 380, 95, "پیگیری عملیاتی / انقضا", ORANGE, "manual"),
        (1660, 1950, 320, 95, "درگاه پیش پرداخت", TEAL, "external"),
        (1100, 1950, 300, 95, "پرداخت موفق؟", TEAL, "decision"),
        (680, 1950, 300, 95, "تامین کننده و رزرو نهایی", TEAL, "external"),
        (335, 1950, 300, 95, "پرداخت اقساط / وصول", TEAL, "external"),
    ]
    def text_center(x, y, w, h, label, color):
        return f'<text x="{x+w/2}" y="{y+43}" text-anchor="middle" font-family="Tahoma,Arial" font-size="25" font-weight="700" fill="#26364A" direction="rtl">{escape(label)}</text>'
    for x, y, w, h, label, color, shape in nodes:
        if shape == "decision":
            points = f"{x+w/2},{y} {x+w},{y+h/2} {x+w/2},{y+h} {x},{y+h/2}"
            parts.append(f'<polygon points="{points}" fill="#FFF4CF" stroke="#{color}" stroke-width="3"/>')
        elif shape == "doc":
            parts.append(f'<path d="M{x} {y} H{x+w-22} L{x+w} {y+22} V{y+h} H{x} Z" fill="#FFFFFF" stroke="#{color}" stroke-width="3"/>')
        elif shape == "manual":
            parts.append(f'<path d="M{x+20} {y} H{x+w-20} L{x+w} {y+h} H{x} Z" fill="#FFF7ED" stroke="#{color}" stroke-width="3"/>')
        elif shape == "external":
            points = f"{x+22},{y} {x+w-22},{y} {x+w},{y+h/2} {x+w-22},{y+h} {x+22},{y} {x},{y+h/2}"
            parts.append(f'<polygon points="{points}" fill="#ECFDF5" stroke="#{color}" stroke-width="3"/>')
        else:
            parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="#FFFFFF" stroke="#{color}" stroke-width="3"/>')
        parts.append(text_center(x, y, w, h, label, color))
    edges = [
        (3740, 608, 3550, 608, ""), (3260, 608, 3080, 608, ""), (2780, 608, 2590, 608, ""),
        (2290, 608, 2100, 608, "اقساطی"), (2100, 670, 2100, 960, ""),
        (2100, 608, 1500, 608, "نقدی"), (1500, 655, 1500, 980, ""),
        (3710, 1062, 3500, 1062, ""), (3200, 1062, 3050, 1062, "بله"),
        (3200, 1115, 3200, 1280, "خیر؛ بازگشت"), (3050, 1280, 2780, 1062, ""),
        (2700, 1062, 2560, 1062, ""), (2220, 1062, 2060, 1062, ""), (1720, 1062, 1560, 1062, ""),
        (1220, 1062, 1060, 1062, ""), (720, 1062, 550, 1062, ""),
        (2150, 1527, 1900, 1527, ""), (1600, 1527, 1360, 1527, "تایید"),
        (1600, 1580, 1600, 1700, "اصلاح / رد"), (1360, 1700, 1040, 1527, ""),
        (1220, 1110, 1820, 1110, "پیش پرداخت > ۰"), (1220, 1110, 900, 1950, ""),
        (1220, 1110, 800, 1110, "تمام اقساطی"), (800, 1110, 800, 1950, ""),
        (1660, 1997, 1400, 1997, ""), (1100, 1997, 990, 1997, "بله"),
        (1100, 2050, 1100, 2150, "خیر؛ تلاش مجدد"), (990, 2150, 1660, 1997, ""),
        (680, 1997, 450, 1997, ""), (450, 1997, 450, 1110, "موفق"),
        (335, 1997, 335, 2150, "سررسید"), (335, 2150, 720, 1062, ""),
        (250, 1062, 250, 950, "اعلان/CRM"),
    ]
    for x1, y1, x2, y2, lab in edges:
        parts.append(f'<path d="M{x1} {y1} L{x2} {y2}" fill="none" stroke="#526174" stroke-width="3" marker-end="url(#arrow)"/>')
        if lab:
            parts.append(f'<text x="{(x1+x2)/2}" y="{(y1+y2)/2-10}" text-anchor="middle" font-family="Tahoma,Arial" font-size="18" fill="#526174" direction="rtl">{escape(lab)}</text>')
    # Exception rail
    parts.append('<rect x="55" y="2285" width="4090" height="110" rx="16" fill="#FFF7ED" stroke="#C2410C" stroke-width="2"/>')
    parts.append('<text x="2100" y="2355" text-anchor="middle" font-family="Tahoma,Arial" font-size="24" font-weight="700" fill="#9A3412">کنترل‌های سراسری: idempotency برای وب‌هوک و فرم، audit log برای اقدام حساس، retry برای API/CRM، محدودیت دسترسی به چک و سیاست انقضا/استرداد</text>')
    parts.append('</svg>')
    SVG_OUT.write_text("\n".join(parts), encoding="utf-8")
    MMD_OUT.write_text("""flowchart RL
    start([شروع]) --> discover[جستجو و انتخاب خدمت]
    discover --> order[ثبت اطلاعات مسافر و ساخت سفارش]
    order --> source{رزرو مستقیم یا استعلام؟}
    source -->|استعلام| quote[/ایجاد Lead و ارجاع فروش/]
    quote --> order
    source -->|مستقیم| validate[اعتبارسنجی ظرفیت و قیمت]
    validate --> summary[خلاصه قیمت و شرایط]
    summary --> payMode{روش پرداخت؟}
    payMode -->|نقدی| cashGateway[[درگاه پرداخت نقدی]]
    cashGateway --> cashOk{پرداخت موفق؟}
    cashOk -->|خیر| cashGateway
    cashOk -->|بله| issueGate[گیت مجوز رزرو و صدور]
    payMode -->|اقساطی| eligibility{واجد شرایط اقساط؟}
    eligibility -->|خیر| cashGateway
    eligibility -->|بله| plan[انتخاب ماه و پیش پرداخت]
    plan --> calc[محاسبه P,D,A,n,r,F,I,T]
    calc --> terms{پذیرش شرایط؟}
    terms -->|خیر| plan
    terms -->|بله| snapshot[ثبت Snapshot نسخه شده]
    snapshot --> docs[بارگذاری چک و مدارک]
    docs --> docsValid{مدارک معتبر؟}
    docsValid -->|خیر| docs
    docsValid -->|بله| review[/بررسی دستی چک/]
    review --> decision{تصمیم؟}
    decision -->|اصلاح| docs
    decision -->|رد| rejected([رد یا شروع مجدد])
    decision -->|تایید| down{پیش پرداخت دارد؟}
    down -->|بله| downGateway[[درگاه پیش پرداخت]]
    downGateway --> downOk{موفق؟}
    downOk -->|خیر| downGateway
    downOk -->|بله| issueGate
    down -->|خیر| issueGate
    issueGate --> supplier[[رزرو یا صدور نزد تامین کننده]]
    supplier --> supplierOk{موفق؟}
    supplierOk -->|خیر| recovery[/پیگیری عملیاتی، جایگزین یا استرداد/]
    supplierOk -->|بله| issueDocs[صدور بلیت، واچر یا قرارداد]
    issueDocs --> portal[نمایش اسناد و اعلان]
    portal --> schedule{خرید اقساطی؟}
    schedule -->|بله| installments[[چرخه سررسید تا تسویه]]
    schedule -->|خیر| done([پایان موفق])
    installments --> done
    issueGate -.-> audit[(Audit + CRM + Notifications)]
    review -.-> audit
    cashGateway -.-> audit
    style issueGate fill:#DCFCE7,stroke:#16A34A
    style rejected fill:#FEE2E2,stroke:#DC2626
    style recovery fill:#FFEDD5,stroke:#C2410C
""", encoding="utf-8")


def create_docx():
    doc = Document()
    sec = doc.sections[0]
    sec.top_margin = Inches(0.65)
    sec.bottom_margin = Inches(0.65)
    sec.left_margin = Inches(0.65)
    sec.right_margin = Inches(0.65)
    styles = doc.styles
    styles["Normal"].font.name = "Tahoma"
    styles["Normal"]._element.rPr.rFonts.set(qn("w:ascii"), "Tahoma")
    styles["Normal"]._element.rPr.rFonts.set(qn("w:hAnsi"), "Tahoma")
    styles["Normal"].font.size = Pt(10.5)
    for s in ("Heading 1", "Heading 2", "Heading 3"):
        styles[s].font.name = "Tahoma"
        styles[s]._element.rPr.rFonts.set(qn("w:ascii"), "Tahoma")
        styles[s]._element.rPr.rFonts.set(qn("w:hAnsi"), "Tahoma")
        styles[s].font.color.rgb = RGBColor(0, 0, 0)

    # Title page content
    p = doc.add_paragraph(style="Title")
    set_rtl(p)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Workflow اجرایی قسطی روو")
    set_run_font(r, size=24, bold=True, color="000000")
    p2 = doc.add_paragraph()
    set_rtl(p2)
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p2.add_run("جریان عملیاتی رزرو، پرداخت نقدی و خرید اقساطی خدمات سفر")
    set_run_font(r, size=13, color="334155")
    add_para(doc, "این سند جریان اجرایی محصول قسطی روو را از کشف خدمت تا رزرو، بررسی چک، پیش پرداخت، صدور اسناد و چرخه اقساط تعریف می کند. Workflow برای تبدیل PRD مصوب به backlog فنی، قراردادهای API، تست و عملیات روزانه استفاده می شود.", size=11, space_after=7)
    add_table(doc, ["مشخصه", "مقدار"], [
        ("منبع", "PRD قسطی روو، نسخه 1.0، 21 سپتامبر 2026"),
        ("دامنه", "کاتالوگ سفر، رزرو مستقیم و استعلام، پرداخت نقدی، خرید اقساطی، CRM، اعلان، پنل مشتری و ادمین"),
        ("قاعده اقساط MVP", "F = (P - D) × 0.06 × n؛ کارمزد خطی روی مانده قابل تقسیط و بدون تعلق به پیش پرداخت"),
        ("خروجی استفاده", "مبنای طراحی API، ماشین وضعیت، پیاده سازی، تست پذیرش و runbook عملیات"),
    ], widths=[1.35, 5.6], font_size=9.2)

    add_heading(doc, "1. دامنه و اصول اجرایی", 1)
    add_bullets(doc, [
        "مسیر نقدی موجود باید بدون اختلال ادامه پیدا کند و در هر سفارش واجد شرایط در کنار مسیر اقساطی در دسترس باشد.",
        "رزرو مستقیم فقط زمانی اجرا می شود که ظرفیت و قیمت از API یا منبع داخلی معتبر باشد؛ در غیر این صورت جریان استعلام و ارجاع به فروش اجرا می شود.",
        "هیچ درخواست اقساطی پیش از ثبت Snapshot مالی، پذیرش شرایط و بارگذاری مدارک وارد بررسی نمی شود.",
        "صرف ایجاد درخواست یا تایید فایل چک مجوز صدور نیست؛ گیت صدور باید همه شروط را دوباره در سمت سرور کنترل کند.",
        "هر تغییر وضعیت اتمی، قابل حسابرسی و idempotent است؛ فرم تکراری یا وب هوک تکراری نباید پرداخت، برنامه اقساط یا صدور را دوباره ایجاد کند.",
        "اطلاعات چک با دسترسی نقش محور و لینک محدود زمانی محافظت می شود و در لاگ عمومی، اعلان یا پشتیبانی عمومی نمایش داده نمی شود.",
    ])

    add_heading(doc, "2. نقش ها و مسئولیت در Workflow", 1)
    add_table(doc, ["نقش", "مسئولیت های اصلی", "محدوده دسترسی"], [
        ("مشتری / مسافر", "انتخاب خدمت، ثبت اطلاعات، انتخاب روش پرداخت، پذیرش شرایط، بارگذاری چک، پرداخت پیش پرداخت و پیگیری", "سفارش ها، وضعیت ها، اسناد و مدارک خودش"),
        ("سامانه", "اعتبارسنجی، قیمت گذاری، Snapshot، کنترل وضعیت، صدور تراکنش، اعلان، CRM و گیت صدور", "داده عملیاتی بر اساس policy و RBAC"),
        ("کارشناس فروش", "رسیدگی به استعلام، قیمت دهی، پیگیری Lead و هماهنگی با مشتری", "استعلام ها و سوابق لازم، بدون دسترسی غیرضروری به تصویر چک"),
        ("کارشناس بررسی چک", "مشاهده امن مدارک، تایید، رد یا درخواست اصلاح همراه با علت", "مدارک و اطلاعات لازم برای تصمیم"),
        ("کارشناس مالی", "مشاهده پیش پرداخت، برنامه اقساط، گزارش و پیگیری وضعیت های مالی", "داده مالی و وضعیت وصول"),
        ("پشتیبانی", "پاسخ گویی، تیکت، ارجاع به فروش/ادمین و توضیح وضعیت", "زمینه سفارش، بدون اطلاعات حساس چک"),
        ("مدیر سیستم", "تنظیم policy، نقش ها، سقف ها، متن شرایط، گزارش و لاگ حسابرسی", "دسترسی مدیریتی ثبت شده در Audit"),
        ("تامین کننده / درگاه / CRM", "ارائه ظرفیت و قیمت، پردازش پرداخت، صدور یا همگام سازی رویداد", "فقط قرارداد API و scope تعریف شده"),
    ], widths=[1.25, 3.1, 2.6], font_size=8.7)

    add_heading(doc, "3. نقشه کلان Workflow", 1)
    add_para(doc, "خوانش نمودار از راست به چپ است. گیت های تصمیم در مسیر نقدی و اقساطی جدا هستند اما هر دو در نقطه مجوز رزرو و صدور به یکدیگر می رسند.", size=10.5)
    if DIAGRAM_PNG.exists():
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run()
        run.add_picture(str(DIAGRAM_PNG), width=Inches(6.85))
        cap = doc.add_paragraph()
        set_rtl(cap)
        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        rr = cap.add_run("شکل 1 - Workflow عملیاتی رزرو و خرید اقساطی")
        set_run_font(rr, size=9, color="475569")
    else:
        add_para(doc, "فایل تصویری Workflow در کنار این سند تولید می شود و پس از رندر در این بخش قرار می گیرد.", size=9, color="475569")

    add_heading(doc, "4. ماشین وضعیت و قواعد گذار", 1)
    add_table(doc, ["وضعیت", "ورودی لازم", "گذار مجاز بعدی", "کنترل خروج"], [
        ("پیش نویس", "محصول و سفارش اولیه", "در انتظار بارگذاری چک یا لغو", "قیمت و انتخاب طرح معتبر"),
        ("در انتظار بارگذاری چک", "طرح و شرایط پذیرفته شده", "در انتظار بررسی یا لغو", "مدارک اجباری کامل و قابل خواندن"),
        ("در انتظار بررسی", "مدارک ارسال شده", "تایید، رد یا نیازمند اصلاح", "پرونده به کارشناس مجاز تخصیص یافته"),
        ("نیازمند اصلاح مدارک", "تصمیم اصلاح با علت قابل نمایش", "در انتظار بررسی یا انقضا", "نسخه جدید سند و شماره دور بررسی"),
        ("تایید شده", "تصمیم تایید ثبت شده", "در انتظار پرداخت پیش پرداخت یا آماده چاپ/صدور", "قیمت و ظرفیت مجدداً معتبر"),
        ("در انتظار پرداخت پیش پرداخت", "D > 0 و تراکنش ساخته شده", "پرداخت شد، ناموفق یا منقضی", "مبلغ و شناسه یکتا با Snapshot منطبق"),
        ("آماده چاپ یا صدور", "چک تایید و شرط مالی برقرار", "چاپ/صدور انجام شد", "قفل هم زمانی و مجوز یک بار مصرف"),
        ("اقساط فعال", "صدور انجام و برنامه ساخته شد", "پرداخت قسط، تسویه، لغو یا نکول", "برنامه نسخه شده و سررسیدها قابل مشاهده"),
        ("رد شده / لغو شده / منقضی", "تصمیم یا پایان مهلت", "در صورت مجاز بودن شروع درخواست جدید", "اثر رزرو، استرداد و اعلان طبق policy"),
    ], widths=[1.55, 2.2, 2.1, 1.1], font_size=8.1)
    add_para(doc, "قاعده مهم: مدیر می تواند policy آینده را تغییر دهد، اما نرخ، تعداد ماه، پیش پرداخت، کارمزد و برنامه درخواست ثبت شده با تغییر تنظیمات آینده بازنویسی نمی شود.", bold_prefix="قاعده مهم:", size=10)

    add_heading(doc, "5. Workflow اصلی از ابتدا تا انتها", 1)
    add_table(doc, ["گام", "اقدام و نقش مسئول", "شرط ورود", "خروجی و رویداد"], [
        ("0", "کاربر مهمان خانه، مقصد، تور، پرواز، هتل، اتوبوس، قطار یا وبلاگ را می بیند و جستجو/فیلتر می کند.", "ورود به سایت", "نمایش نتیجه، ثبت analytics و در صورت تعامل Lead context"),
        ("1", "کاربر صفحه جزئیات را باز می کند و برنامه سفر، قیمت، ظرفیت، خدمات و لغو را می خواند.", "نتیجه جستجو یا لینک محتوا", "view_product و ثبت منبع کمپین"),
        ("2", "کاربر «رزرو اکنون» یا «درخواست استعلام» را انتخاب می کند؛ سامانه بر اساس source و قوانین، Login/Signup/Guest را کنترل می کند.", "محصول قابل اقدام", "Draft Order یا Lead/Quote"),
        ("3", "در استعلام، سامانه درخواست را به فروش اختصاص می دهد؛ در رزرو مستقیم، قیمت و ظرفیت از API خارجی یا منبع داخلی گرفته می شود.", "نوع جریان مشخص", "Quote status یا Availability Snapshot"),
        ("4", "کاربر اطلاعات مسافر/سفر را وارد می کند و سامانه اعتبارسنجی فرمت، کامل بودن و قواعد محصول را اجرا می کند.", "Availability معتبر", "Passenger validation و Draft Order"),
        ("5", "خلاصه سفارش شامل قیمت نهایی، تخفیف، هزینه ها، مالیات، ظرفیت و شرایط لغو به کاربر نمایش داده می شود.", "Draft معتبر", "Price Snapshot و رضایت برای ادامه"),
        ("6", "کاربر روش پرداخت نقدی یا اقساطی را انتخاب می کند؛ سامانه Eligibility را در سمت سرور کنترل می کند.", "خلاصه سفارش", "Cash Flow یا Installment Request"),
        ("7", "در مسیر نقدی پرداخت ایجاد، درگاه پردازش و نتیجه idempotent تایید می شود. در مسیر اقساطی طرح و Snapshot مالی ساخته می شود.", "روش پرداخت مشخص", "Payment Intent یا Installment Draft"),
        ("8", "در اقساط، کاربر تعداد ماه و D را انتخاب می کند؛ سامانه A، F، I و T را آنی اما سمت سرور محاسبه می کند.", "طرح مجاز", "نمایش شفاف تعهد و برنامه پیشنهادی"),
        ("9", "کاربر شرایط اقساط و تعهدات چک را می پذیرد و فایل های لازم را بارگذاری می کند.", "محاسبه و متن شرایط", "Cheque Document و Review Case"),
        ("10", "کارشناس مجاز بررسی می کند و یکی از تایید، رد یا اصلاح را با علت و زمان ثبت می نماید.", "مدارک کامل و قابل مشاهده", "Status transition، اعلان و CRM event"),
        ("11", "در صورت تایید، سامانه قیمت/ظرفیت را دوباره بررسی می کند. D>0 به پیش پرداخت می رود؛ D=0 مستقیم به گیت صدور می رود.", "Approved", "Down Payment Intent یا Ready to Issue"),
        ("12", "پیش پرداخت از طریق درگاه انجام می شود؛ برگشت، خطا، وب هوک تکراری و انقضا کنترل می شود.", "Approved و D>0", "DownPayment status و مجوز صدور"),
        ("13", "گیت صدور همه شروط را کنترل می کند؛ سپس تامین کننده رزرو/صدور نهایی را انجام می دهد.", "چک تایید + شرط پرداخت", "Ticket/Voucher/Contract یا Recovery Case"),
        ("14", "سامانه اسناد، فاکتور، برنامه اقساط و اعلان را در پنل مشتری نمایش می دهد و CRM را به روز می کند.", "Supplier success", "Booking/Issue completed"),
        ("15", "برای خرید اقساطی برنامه سررسید فعال می شود و تا پرداخت کامل، اعلان، پیگیری و ثبت وصول انجام می شود.", "Installment Plan فعال", "Settled یا Arrears/Default طبق policy"),
    ], widths=[0.45, 3.3, 1.55, 1.7], font_size=7.8)

    add_heading(doc, "6. شاخه های جزئی و کنترل های دقیق", 1)
    add_heading(doc, "6.1 مسیر استعلام و فروش دستی", 2)
    add_bullets(doc, [
        "فرم استعلام باید مقصد، تاریخ، تعداد مسافر، بودجه، نوع خدمت و اطلاعات تماس را بگیرد و پیش از ایجاد Lead اعتبارسنجی کند.",
        "پس از ثبت، Lead/Quote با منبع، campaign، محصول و زمینه مکالمه به CRM Push شود؛ شکست Push در صف retry بماند.",
        "کارشناس فروش قیمت یا سوال تکمیلی را ثبت و وضعیت را به‌روز می کند؛ پیام تایید و نتیجه در پنل مشتری نمایش داده می شود.",
        "اگر استعلام به رزرو تبدیل شد، Lead و Booking باید با شناسه مشترک به فرصت/معامله CRM متصل شوند.",
    ])
    add_heading(doc, "6.2 مسیر رزرو مستقیم و پرداخت نقدی", 2)
    add_bullets(doc, [
        "پس از انتخاب محصول، Availability و Price از API گرفته و با TTL/نسخه منبع ذخیره شود.",
        "Payment Intent فقط از سمت سرور ایجاد شود و مبلغ آن از Snapshot خوانده شود؛ مبلغ ارسالی مرورگر قابل اعتماد نیست.",
        "Callback و Webhook هر دو با provider transaction id، signature و idempotency key بررسی شوند.",
        "رزرو نزد تامین کننده پس از پرداخت موفق ایجاد شود؛ خطای تامین کننده مسیر Recovery شامل retry، جایگزین یا استرداد را باز کند.",
    ])
    add_heading(doc, "6.3 مسیر محاسبه و ثبت درخواست اقساط", 2)
    add_para(doc, "فرمول نسخه MVP باید در تنظیمات و متن شرایط یکسان باشد:")
    add_table(doc, ["نماد", "معنا", "قاعده"], [
        ("P", "قیمت نهایی سفارش پس از تخفیف و هزینه های عادی", "مبنای سفارش"),
        ("D", "پیش پرداخت نقدی", "تمام اقساطی: صفر؛ ترکیبی: بزرگ تر از صفر و کوچک تر از P"),
        ("A", "مانده قابل تقسیط", "A = P - D"),
        ("n", "تعداد ماه", "از گزینه های مجاز مدیر"),
        ("r", "نرخ ماهانه", "0.06"),
        ("F", "مجموع کارمزد", "F = A × r × n"),
        ("I", "مبلغ هر قسط", "I = (A + F) / n؛ اختلاف گرد کردن در قسط آخر"),
        ("T", "کل تعهد", "T = D + A + F"),
    ], widths=[0.6, 2.45, 3.95], font_size=8.8)
    add_para(doc, "نمونه کنترل: برای P=100,000,000، D=40,000,000 و n=3، مقدار A=60,000,000، F=10,800,000، هر قسط=23,600,000 و T=110,800,000 است.", bold_prefix="نمونه کنترل:", size=10)
    add_heading(doc, "6.4 بارگذاری و بررسی چک", 2)
    add_table(doc, ["مرحله", "اقدام کاربر/سیستم", "شکست و بازیابی"], [
        ("بارگذاری", "JPG، PNG و PDF بر اساس سقف تنظیم پذیر؛ فایل به user، order، زمان و دور بررسی متصل شود.", "نوع/حجم نامعتبر: خطای قابل فهم و بارگذاری مجدد"),
        ("اعتبارسنجی فنی", "اسکن فرمت، اندازه، خوانایی پایه و کنترل دسترسی.", "Reject technical؛ بدون ارسال به کارشناس"),
        ("صف بررسی", "پرونده به کارشناس مجاز با SLA و lock تخصیص یابد.", "عدم دسترس کارشناس: reassignment و اعلان داخلی"),
        ("تصمیم", "تایید، رد یا نیازمند اصلاح؛ علت مشتری و یادداشت داخلی جدا باشد.", "رد: صدور مسدود؛ اصلاح: نسخه جدید و دور جدید"),
        ("پس از تصمیم", "Status، اعلان، CRM event و Audit atomically ثبت شوند.", "شکست همگام سازی: outbox و retry"),
    ], widths=[1.2, 3.25, 2.55], font_size=8.6)
    add_heading(doc, "6.5 پیش پرداخت، گیت صدور و تامین کننده", 2)
    add_bullets(doc, [
        "اگر D بزرگ تر از صفر است، کاربر پیش از تایید چک نباید به درگاه هدایت شود.",
        "پس از تایید چک، Down Payment Intent با amount برابر Snapshot ساخته شود؛ amount یا policy از مرورگر پذیرفته نشود.",
        "اگر D صفر است، پس از تایید چک، مسیر مستقیماً به Ready to Issue می رود و پرداخت آنلاین پیش پرداخت وجود ندارد.",
        "مجوز چاپ/صدور باید یک بار مصرف، دارای lock و قابل حسابرسی باشد؛ سپس Supplier Booking/Issue اجرا شود.",
        "در شکست تامین کننده، رزرو مجدد، جایگزین، استرداد یا اقدام دستی طبق policy اجرا شود و بدون نتیجه قطعی وضعیت موفق صادر نشود.",
    ])
    add_heading(doc, "6.6 چرخه بعد از صدور و اقساط", 2)
    add_bullets(doc, [
        "پس از صدور، Installment rows با شماره، مبلغ، سررسید، وضعیت و رسید ساخته شوند و به مشتری نمایش داده شوند.",
        "برای هر سررسید، اعلان قبل از موعد، روز موعد و پس از تاخیر با ترجیحات مجاز ارسال شود.",
        "پرداخت قسط یا ثبت وصول با شناسه یکتا ثبت شود؛ تلاش تکراری نباید دو بار وصول یا مانده را کم کند.",
        "نکول، تاخیر، برگشت چک و مسئولیت وصول تا زمان تصویب policy کسب و کار به عنوان exception عملیاتی باقی می ماند.",
    ])

    add_heading(doc, "7. رویدادها و یکپارچه سازی ها", 1)
    add_table(doc, ["رویداد", "CRM", "اعلان", "Audit"], [
        ("ثبت نام", "ایجاد/به روزرسانی مشتری", "ایمیل تایید", "ثبت actor و زمان"),
        ("ارسال استعلام", "ایجاد Lead و تخصیص", "تایید دریافت", "payload hash و نتیجه"),
        ("ایجاد رزرو", "ایجاد Opportunity/Booking", "خلاصه سفارش", "Snapshot و منبع قیمت"),
        ("ثبت درخواست اقساط", "Installment application", "ثبت درخواست", "policy version و محاسبه"),
        ("بارگذاری چک", "در صورت مجاز بودن فقط metadata", "دریافت مدرک", "مشاهده/آپلود با نقش"),
        ("تصمیم بررسی", "تصمیم و وضعیت", "تایید/رد/اصلاح", "علت مشتری و یادداشت داخلی جدا"),
        ("پرداخت پیش پرداخت", "Payment update", "موفق/ناموفق", "provider id و idempotency"),
        ("آماده چاپ/صدور", "Issue status", "آماده شدن سند", "مجوز یک بار مصرف"),
        ("سررسید/پرداخت قسط", "Installment status", "یادآوری/رسید", "مبلغ، زمان و نتیجه"),
        ("پشتیبانی", "Ticket/Task", "به روزرسانی تیکت", "دسترسی و تغییر وضعیت"),
    ], widths=[1.7, 2.0, 1.55, 1.75], font_size=8.1)
    add_para(doc, "الگوی پیشنهادی برای همه Pushها Outbox + retry با backoff و dead-letter است؛ APIهای خارجی و CRM نباید تراکنش اصلی را بی دلیل قفل کنند.", bold_prefix="الگوی پیشنهادی:", size=10)

    add_heading(doc, "8. استثناها و مسیرهای بازیابی", 1)
    add_table(doc, ["سناریو", "رفتار سامانه", "مالک اقدام", "معیار پایان"], [
        ("API تامین کننده timeout", "نمایش پیام قابل فهم، retry کنترل شده و عدم کسر دوباره مبلغ", "سیستم / ادمین", "Availability یا نتیجه نهایی"),
        ("قیمت یا ظرفیت تغییر کرد", "مسدود کردن صدور، Snapshot جدید و نیاز به پذیرش مجدد در صورت تغییر مالی", "سیستم / مشتری", "قیمت جدید پذیرفته یا درخواست لغو"),
        ("پرداخت ناموفق", "حفظ وضعیت، retry تا مهلت policy و جلوگیری از رکورد تکراری", "مشتری / مالی", "موفق، منقضی یا لغو"),
        ("وب هوک تکراری", "بررسی idempotency و برگرداندن نتیجه قبلی بدون side effect", "سیستم", "یک Payment/Issue معتبر"),
        ("مدرک ناقص یا رد", "علت قابل فهم، عدم صدور و امکان اصلاح در مهلت", "مشتری / بررسی", "بررسی مجدد یا انقضا"),
        ("عدم همگام سازی CRM", "ثبت outbox، retry، هشدار داشبورد و امکان تلاش دستی", "ادمین", "Sync success یا رسیدگی دستی"),
        ("انقضای تکمیل مدارک", "تغییر وضعیت، آزادسازی رزرو طبق policy و اعلان", "سیستم / عملیات", "لغو یا شروع مجدد مجاز"),
        ("شکست صدور نزد تامین کننده", "Recovery Case برای retry، جایگزین یا استرداد", "عملیات / فروش", "اسناد صادر یا پرونده استرداد بسته"),
    ], widths=[1.55, 3.2, 1.15, 1.1], font_size=8.0)

    add_heading(doc, "9. قرارداد داده و کنترل هم زمانی", 1)
    add_bullets(doc, [
        "InstallmentPlan باید Snapshot قیمت P، پیش پرداخت D، مانده A، تعداد ماه n، نرخ r، کارمزد F، تعهد T، نسخه policy و زمان محاسبه را نگهداری کند.",
        "هر ChequeDocument باید storage key خصوصی، checksum، نوع فایل، اندازه، uploader، زمان، review round، status و دلیل رد/اصلاح داشته باشد.",
        "ReviewCase باید reviewer، decision، customer reason، internal note، timestamp و version را جدا ذخیره کند.",
        "DownPayment باید provider transaction id، amount snapshot، status، callback payload hash و زمان های ایجاد/تایید را نگهداری کند.",
        "AuditEvent باید actor، role، action، entity، request id، result و زمان را ثبت کند؛ داده حساس فایل چک یا اطلاعات پرداخت خام در آن ذخیره نشود.",
        "قفل هم زمانی روی transitionهای حساس شامل approve، create payment، issue authorization و supplier booking اعمال شود.",
    ])

    add_heading(doc, "10. ترتیب پیاده سازی پیشنهادی", 1)
    add_table(doc, ["مرحله", "خروجی قابل تحویل", "وابستگی", "گیت عبور"], [
        ("A. تثبیت policy", "تعداد ماه، سقف مبلغ، حداقل D، نوع چک، SLA، مهلت، لغو/استرداد و معنای صدور", "تصمیم کسب و کار", "امضای policy و متن شرایط"),
        ("B. قراردادها و معماری", "State machine، مدل داده، API contract، event catalog، RBAC و threat model", "A", "Review فنی و امنیتی"),
        ("C. هسته سفارش", "Auth، محصول، استعلام، رزرو Draft، Availability، Snapshot و پنل پایه", "B", "رزرو نقدی در staging"),
        ("D. پرداخت نقدی", "Payment Intent، Callback/Webhook، فاکتور، retry و CRM payment event", "C و درگاه", "تست success/fail/replay"),
        ("E. ماژول اقساط", "Eligibility، محاسبه، پذیرش، Cheque Document، Review Case و Status machine", "B و C", "تست فرمول و transition"),
        ("F. پیش پرداخت و گیت صدور", "DownPayment، Issue Authorization، Supplier booking و Recovery Case", "D و E", "تست مسیر D>0 و D=0"),
        ("G. پنل، اعلان و CRM", "وضعیت، اسناد، برنامه، اعلان ها، Outbox و گزارش عملیات", "D تا F", "قابل پیگیری end-to-end"),
        ("H. QA و راه اندازی محدود", "تست API، پرداخت، امنیت، عملکرد، UAT، آموزش و Pilot", "A تا G", "Go/No-Go و rollback آماده"),
    ], widths=[1.05, 3.0, 1.25, 1.7], font_size=8.3)

    add_heading(doc, "11. معیارهای پذیرش Workflow", 1)
    add_table(doc, ["شناسه", "معیار پذیرش", "مدرک تست"], [
        ("WF-01", "کاربر واجد شرایط می تواند تعداد ماه و D را انتخاب کند و P، A، F، I و T با فرمول نسخه شده نمایش داده شود.", "محاسبه سمت سرور و تست مرزی"),
        ("WF-02", "در مسیر ترکیبی، پیش از تایید چک هیچ پرداختی ایجاد نمی شود.", "لاگ بدون Payment Intent پیش از approve"),
        ("WF-03", "در مسیر تمام اقساطی، پس از تایید چک و بدون پیش پرداخت به گیت صدور می رسد.", "سناریوی D=0"),
        ("WF-04", "رد یا اصلاح چک، صدور را مسدود و علت قابل نمایش را ثبت می کند.", "Review Case + UI"),
        ("WF-05", "وب هوک تکراری یک Payment، Plan یا Issue اضافی ایجاد نمی کند.", "Replay test"),
        ("WF-06", "تغییر policy مدیر، Snapshot درخواست قبلی را تغییر نمی دهد.", "Regression روی version"),
        ("WF-07", "کاربر یا نقش غیرمجاز به فایل چک و یادداشت داخلی دسترسی ندارد.", "RBAC و URL expiry test"),
        ("WF-08", "هر گذار حساس همزمان در Status، CRM/Outbox، Notification و Audit قابل مشاهده است.", "Event consistency test"),
        ("WF-09", "شکست API، درگاه، CRM و تامین کننده مسیر بازیابی مشخص و قابل پیگیری دارد.", "Chaos/negative scenarios"),
        ("WF-10", "پس از صدور، اسناد و برنامه اقساط در پنل و اعلان مشتری قابل مشاهده است.", "End-to-end UAT"),
    ], widths=[0.75, 4.55, 1.7], font_size=8.4)

    add_heading(doc, "12. تصمیم های باز قبل از توسعه", 1)
    add_para(doc, "این موارد در PRD به عنوان تصمیم باز آمده اند و تا نهایی شدن نباید در کد به مقدار ثابت تبدیل شوند:")
    add_bullets(doc, [
        "آیا ۶ درصد برای تمام ماه های انتخابی اعمال می شود یا ماه اول استثنا دارد؟ مبنای MVP فعلی اعمال برای هر ماه است.",
        "تعداد ماه های مجاز، حداقل/حداکثر مبلغ سفارش، حداقل پیش پرداخت و دسته های مجاز چیست؟",
        "نوع و تعداد چک، الزام صیادی/الکترونیکی، فیلدهای لازم و SLA بررسی چیست؟",
        "منظور دقیق از چاپ/صدور، عمر Hold موجودی و قیمت تا زمان تصمیم چک چیست؟",
        "سیاست لغو، استرداد، نکول، تاخیر، برگشت چک و مسئولیت وصول چگونه است؟",
        "کانال های اعلان قطعی، تقویم سررسید، timezone و تقویم محلی کدام اند؟",
    ])

    add_heading(doc, "13. خروجی های اجرایی تیم", 1)
    add_bullets(doc, [
        "State transition diagram و جدول guard/event برای توسعه بک اند.",
        "OpenAPI برای Eligibility، Calculator، Draft، Documents، Review، Down Payment، Webhook و Issue Authorization.",
        "ماتریس RBAC و threat model داده های چک.",
        "Event catalog برای CRM، اعلان، Audit و Outbox.",
        "سناریوهای تست قابل تبدیل به automated test و UAT script.",
        "Runbook کارشناسی برای بررسی، اصلاح، رد، انقضا، retry، استرداد و پیگیری تامین کننده.",
    ])

    # Footer
    footer = sec.footer
    fp = footer.paragraphs[0]
    set_rtl(fp)
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fr = fp.add_run("Workflow قسطی روو | سند اجرایی مبتنی بر PRD مصوب")
    set_run_font(fr, size=8, color="64748B")
    doc.core_properties.title = "Workflow اجرایی قسطی روو"
    doc.core_properties.subject = "جریان عملیاتی رزرو و خرید اقساطی خدمات سفر"
    doc.core_properties.author = "تیم محصول قسطی روو"
    doc.save(DOCX_OUT)


if __name__ == "__main__":
    make_svg()
    create_docx()
    print("workflow svg, mermaid and docx created")
