from __future__ import annotations

from html import escape
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

from build_workflow import (
    ROOT,
    NAVY,
    BLUE,
    GREEN,
    ORANGE,
    PINK,
    TEAL,
    add_bullets,
    add_heading,
    add_para,
    add_table,
    set_rtl,
    set_run_font,
)


WORK = ROOT / "flow_work"
OUT_DOCX = ROOT / "Implementation_Plan_قسطی_روو.docx"
ROADMAP_SVG = WORK / "implementation_roadmap.svg"
ROADMAP_PNG = WORK / "implementation_roadmap.png"


def make_roadmap_svg():
    width, height = 4200, 1680
    x0, col, y0 = 860, 225, 420
    rows = [
        ("تصمیم و قرارداد", 0, 0, "#FDE68A"),
        ("Foundation و معماری", 1, 3, "#DBEAFE"),
        ("UX و سایت عمومی", 1, 4, "#E9D5FF"),
        ("کاتالوگ و استعلام", 3, 5, "#CFFAFE"),
        ("سفارش و پرداخت نقدی", 4, 6, "#D1FAE5"),
        ("اقساط و بررسی چک", 6, 9, "#FCE7F3"),
        ("صدور و یکپارچه سازی", 8, 10, "#FFE4C7"),
        ("QA و UAT", 10, 12, "#E0E7FF"),
        ("Pilot و انتشار", 12, 14, "#DCFCE7"),
    ]
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="#F8FAFC"/>',
        '<rect x="55" y="45" width="4090" height="190" rx="22" fill="#12366B"/>',
        '<text x="2100" y="130" text-anchor="middle" font-family="Tahoma,Arial" font-size="50" font-weight="700" fill="#FFFFFF">نقشه راه اجرای MVP قسطی روو</text>',
        '<text x="2100" y="185" text-anchor="middle" font-family="Tahoma,Arial" font-size="24" fill="#DCE8FA">سناریوی مبنا: 14 اسپرینت دو هفته ای، با اجرای موازی UX، DevOps و آماده سازی محتوا</text>',
    ]
    for i in range(14):
        x = x0 + i * col
        parts.append(f'<rect x="{x}" y="{y0-65}" width="{col}" height="65" fill="#E2E8F0" stroke="#CBD5E1"/>')
        parts.append(f'<text x="{x+col/2}" y="{y0-24}" text-anchor="middle" font-family="Tahoma,Arial" font-size="22" font-weight="700" fill="#243B53">S{i}</text>')
        parts.append(f'<line x1="{x}" y1="{y0}" x2="{x}" y2="{y0+1000}" stroke="#CBD5E1" stroke-width="2"/>')
    parts.append(f'<line x1="{x0+14*col}" y1="{y0}" x2="{x0+14*col}" y2="{y0+1000}" stroke="#CBD5E1" stroke-width="2"/>')
    for idx, (label, start, end, fill) in enumerate(rows):
        y = y0 + idx * 106
        parts.append(f'<rect x="110" y="{y+14}" width="700" height="76" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>')
        parts.append(f'<text x="775" y="{y+64}" text-anchor="end" font-family="Tahoma,Arial" font-size="26" font-weight="700" fill="#26364A">{escape(label)}</text>')
        x = x0 + start * col + 12
        w = (end - start + 1) * col - 24
        parts.append(f'<rect x="{x}" y="{y+14}" width="{w}" height="76" rx="12" fill="{fill}" stroke="#64748B" stroke-width="2"/>')
    # Gates
    gates = [(0, "G0: Policy"), (1, "G1: Foundation"), (6, "G2: Cash"), (10, "G3: Installment"), (12, "G4: Pilot"), (14, "G5: Launch")]
    for pos, label in gates:
        x = x0 + pos * col
        parts.append(f'<line x1="{x}" y1="{y0-115}" x2="{x}" y2="{y0+1005}" stroke="#12366B" stroke-width="3" stroke-dasharray="8 8"/>')
        parts.append(f'<rect x="{x-88}" y="{y0+1020}" width="176" height="48" rx="14" fill="#12366B"/>')
        parts.append(f'<text x="{x}" y="{y0+1052}" text-anchor="middle" font-family="Tahoma,Arial" font-size="17" fill="#FFFFFF">{escape(label)}</text>')
    parts.append('<text x="2100" y="1600" text-anchor="middle" font-family="Tahoma,Arial" font-size="21" fill="#475569">APIهای رزرو مستقیم پرواز، هتل، اتوبوس و قطار در مسیر توسعه بعد از Pilot قرار می گیرند، مگر آنکه یک تامین کننده آماده، Sandbox و قرارداد تست شده پیش از G1 داشته باشد.</text>')
    parts.append('</svg>')
    ROADMAP_SVG.write_text("\n".join(parts), encoding="utf-8")


def page_break(doc):
    doc.add_page_break()


def add_small_note(doc, text):
    p = doc.add_paragraph()
    set_rtl(p)
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p.paragraph_format.space_after = Pt(6)
    run = p.add_run(text)
    set_run_font(run, size=9, color="475569")


def create_docx():
    doc = Document()
    sec = doc.sections[0]
    sec.top_margin = Inches(0.62)
    sec.bottom_margin = Inches(0.62)
    sec.left_margin = Inches(0.62)
    sec.right_margin = Inches(0.62)
    styles = doc.styles
    styles["Normal"].font.name = "Tahoma"
    styles["Normal"]._element.rPr.rFonts.set(qn("w:ascii"), "Tahoma")
    styles["Normal"]._element.rPr.rFonts.set(qn("w:hAnsi"), "Tahoma")
    styles["Normal"].font.size = Pt(10.5)
    for name in ("Heading 1", "Heading 2", "Heading 3"):
        styles[name].font.name = "Tahoma"
        styles[name]._element.rPr.rFonts.set(qn("w:ascii"), "Tahoma")
        styles[name]._element.rPr.rFonts.set(qn("w:hAnsi"), "Tahoma")
        styles[name].font.color.rgb = RGBColor(0, 0, 0)

    # Cover page
    title = doc.add_paragraph(style="Title")
    set_rtl(title)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(title.add_run("برنامه پیاده سازی قسطی روو"), size=25, bold=True, color="000000")
    subtitle = doc.add_paragraph()
    set_rtl(subtitle)
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(subtitle.add_run("برنامه اجرایی مرحله بندی شده برای MVP پلتفرم رزرو و خرید اقساطی خدمات سفر"), size=13, color="334155")
    add_para(doc, "این برنامه، PRD قسطی روو را به دامنه تحویل، معماری، Work Breakdown Structure، اسپرینت، وابستگی، کنترل کیفیت و گیت انتشار تبدیل می کند. سناریوی مبنا یک MVP کنترل شده است که ابتدا فروش تور/مقصد و استعلام را راه اندازی می کند و خرید اقساطی را برای دسته های محدود با بررسی دستی چک ارائه می دهد.", size=11, space_after=8)
    add_table(doc, ["مشخصه", "برنامه مبنا"], [
        ("منبع", "PRD قسطی روو نسخه 1.0، 21 سپتامبر 2026"),
        ("مدت برنامه", "28 هفته، 14 اسپرینت دو هفته ای؛ UX، DevOps، محتوا و QA از ابتدا موازی اجرا می شوند"),
        ("دامنه انتشار اول", "کاتالوگ و استعلام، حساب کاربری، پنل مشتری و ادمین، پرداخت نقدی، اقساط با بررسی دستی چک، CRM، اعلان و گزارش پایه"),
        ("دامنه توسعه بعد", "رزرو APIهای پرواز/هتل/اتوبوس/قطار، وصول خودکار اقساط، اعتبارسنجی خودکار، اپ موبایل، BI پیشرفته و چندزبانه/چندارزی"),
        ("پیش فرض کلیدی", "APIهای چندگانه تامین کننده شرط Launch MVP نیستند؛ هر اتصال زنده فقط پس از قرارداد، Sandbox و Contract Test وارد برنامه می شود"),
    ], widths=[1.42, 5.45], font_size=9.1)
    add_heading(doc, "خلاصه مدیریتی", 1)
    add_para(doc, "مسیر بحرانی پروژه از تصمیم های حقوقی و مالی شروع می شود، سپس به انتخاب درگاه، CRM، تعریف صدور و طراحی ماشین وضعیت می رسد. پس از تثبیت این موارد، هسته سفارش و پرداخت نقدی ساخته می شود و ماژول اقساط روی همان هسته اضافه می گردد. انتشار عمومی فقط پس از Pilot محدود با عملیات واقعی و خروج از گیت های مالی، امنیتی و عملیاتی انجام می شود.", size=10.8)
    add_table(doc, ["خروجی تصمیم", "زمان لازم", "مالک تصمیم", "اثر در صورت تاخیر"], [
        ("سیاست مالی و حقوقی اقساط", "تا پایان S0", "Product Owner، مالی، حقوقی", "توقف ماژول اقساط و متن شرایط"),
        ("Gateway و قرارداد Webhook", "تا پایان S1", "مالی، Tech Lead", "توقف پرداخت نقدی و پیش پرداخت"),
        ("CRM و mapping رویدادها", "تا پایان S1", "فروش/CRM Owner، Tech Lead", "توقف پذیرش CRM در MVP"),
        ("تعریف صدور و Hold قیمت/ظرفیت", "تا پایان S2", "عملیات، فروش، Product Owner", "توقف گیت صدور و رزرو"),
        ("نوع/تعداد چک و SLA بررسی", "تا پایان S2", "مالی، حقوقی، عملیات", "توقف صف بررسی و Pilot"),
    ], widths=[2.25, 1.0, 1.85, 1.75], font_size=8.3)

    page_break(doc)
    add_heading(doc, "1. دامنه تحویل و مرزهای انتشار", 1)
    add_para(doc, "برنامه، دامنه PRD را به دو سطح اجرایی تفکیک می کند: MVP برای اعتبارسنجی فروش و عملیات اقساط با ریسک پایین، و Releaseهای توسعه برای یکپارچه سازی های زنده و اتوماسیون های پیچیده. این تفکیک، مسیر نقدی را پایدار نگه می دارد و خرید اقساطی را بدون وابستگی غیرضروری به همه APIهای سفر راه اندازی می کند.", size=10.6)
    add_table(doc, ["قابلیت", "MVP انتشار اول", "Release بعد", "دلیل تصمیم"], [
        ("سایت عمومی و SEO پایه", "خانه، درباره، خدمات، مقاصد، پکیج تور، وبلاگ، FAQ، تماس، Sitemap و Robots", "SEO پیشرفته، محتوای چندزبانه و شخصی سازی", "برای جذب Lead و اعتبار برند ضروری است"),
        ("کاتالوگ و محتوا", "CMS داخلی برای پکیج، مقصد، گالری، FAQ و بلاگ", "موتور پیشنهاددهی، محتوای چندارزی", "بدون وابستگی به API خارجی قابل تحویل است"),
        ("فروش", "استعلام، Lead، قیمت دهی دستی، رزرو Draft برای دسته محدود", "رزرو مستقیم فراگیر و multi-supplier", "PRD APIهای سفر را به آمادگی تامین کننده مشروط کرده است"),
        ("پرداخت", "یک Gateway، پرداخت نقدی، پیش پرداخت و Webhook امن", "Refund خودکار و درگاه های متعدد", "کنترل مالی و reconciliation ابتدا باید تثبیت شود"),
        ("اقساط", "Eligibility، محاسبه، Snapshot، چک، Review دستی، گیت صدور، Schedule", "اعتبارسنجی خودکار، وصول خودکار، پیگیری حقوقی", "اینها خارج از MVP PRD یا وابسته به policy جداگانه اند"),
        ("پنل ها", "پنل مشتری و ادمین عملیاتی، صف چک، گزارش پایه", "BI پیشرفته، workflow سفارشی گسترده", "عملیات Pilot به این سطح نیاز دارد"),
        ("CRM و اعلان", "Push/Outbox برای رویدادهای اصلی، ایمیل/SMS پایه", "کانال های پیام رسان، segmentation پیشرفته", "فروش و عملیات باید قابل پیگیری باشند"),
        ("پشتیبانی", "فرم تماس، تیکت پایه و زمینه سفارش", "چت بات/چت زنده پیشرفته", "چت در PRD توسعه آینده قرار گرفته است"),
    ], widths=[1.18, 2.18, 1.75, 1.8], font_size=7.85)
    add_heading(doc, "1.1 تعریف محصول قابل انتشار", 2)
    add_bullets(doc, [
        "کاربر بتواند خدمات و پکیج ها را جستجو کند، استعلام ثبت کند یا در دسته مجاز وارد رزرو شود.",
        "کاربر ثبت نام شده بتواند وضعیت استعلام، رزرو، پرداخت، اسناد و برنامه اقساط خود را ببیند.",
        "پرداخت نقدی بدون تکرار تراکنش انجام شود و رسید، وضعیت رزرو و CRM به روز شوند.",
        "برای سفارش واجد شرایط، کاربر بتواند تمام اقساطی یا پیش پرداخت به اضافه اقساط را انتخاب کند و محاسبه شفاف ببیند.",
        "کارشناس مجاز بتواند پرونده چک را با علت رد/اصلاح بررسی کند و صدور قبل از عبور از گیت مجاز نباشد.",
        "مدیر بتواند policy، دسته های مجاز، ماه های مجاز، حدها، محتوا، درخواست ها، رزروها و گزارش پایه را مدیریت کند.",
    ])

    add_heading(doc, "2. پیش نیازهای مسدودکننده توسعه", 1)
    add_para(doc, "این تصمیم ها باید به صورت نسخه دار در دفتر تصمیم محصول ثبت شوند. هیچ کدام نباید به ثابت کد تبدیل شود؛ مقدارهای policy در پنل ادمین یا configuration کنترل شده نگهداری می شوند.", size=10.5)
    add_table(doc, ["شناسه", "تصمیم لازم", "مالک", "خروجی قابل قبول", "موعد"], [
        ("D-01", "قاعده 6 درصد، rounding و واحد پول", "مالی و Product Owner", "فرمول مصوب، مثال های مرزی و متن Terms", "پایان S0"),
        ("D-02", "ماه های مجاز، min/max مبلغ، min D و categoryهای eligible", "مالی و فروش", "Policy matrix نسخه 1", "پایان S0"),
        ("D-03", "نوع/تعداد چک، metadata، فرمت، حجم، retention و SLA", "حقوقی، مالی و عملیات", "Document policy و SOP بررسی", "پایان S1"),
        ("D-04", "معنای چاپ/صدور و زمان Hold قیمت/موجودی", "عملیات و فروش", "State contract برای Issue Authorization", "پایان S2"),
        ("D-05", "لغو، استرداد، انقضا، نکول و برگشت چک", "حقوقی و مالی", "Policy exception و مسئولیت ها", "پایان S2"),
        ("D-06", "انتخاب Gateway، CRM و سرویس اعلان", "بیزنس Owner و Tech Lead", "Sandbox، credential، SLA و مسئول قرارداد", "پایان S1"),
        ("D-07", "تامین کننده اولیه برای رزرو مستقیم", "فروش و عملیات", "API contract یا تصمیم صریح برای استعلام محور", "پایان S2"),
        ("D-08", "مالکیت داده و دسترسی نقش ها", "Security Owner و بیزنس", "RBAC matrix و data sharing policy", "پایان S1"),
    ], widths=[0.55, 2.5, 1.15, 2.0, 0.7], font_size=7.9)

    page_break(doc)
    add_heading(doc, "3. الگوی تحویل و تیم مورد نیاز", 1)
    add_para(doc, "برنامه بر مبنای اسپرینت های دو هفته ای اجرا می شود. تیم توسعه در طول Sprint به تغییر scope پاسخ نمی دهد؛ تغییرات وارد Backlog شده و در Refinement با Product Owner اولویت بندی می شوند. هر Sprint با Demo قابل مشاهده، گزارش کیفیت و تصمیم ادامه یا اصلاح خاتمه می یابد.", size=10.5)
    add_table(doc, ["نقش", "ظرفیت پیشنهادی", "مسئولیت اجرایی"], [
        ("Product Owner و Business Analyst", "1.0 FTE", "اولویت، تصمیم های policy، پذیرش، UAT و مدیریت ذی نفعان"),
        ("UX/UI Designer", "1.0 FTE تا S6 سپس 0.4", "RTL/mobile-first، Design System، Checkout، Admin Review و usability test"),
        ("Tech Lead / Architect", "1.0 FTE", "ADR، مرز ماژول ها، امنیت، API contract، code review و معماری داده"),
        ("Backend Engineers", "2.0 FTE", "Order، Payment، Installment، Admin API، CRM، Notification و Integrations"),
        ("Frontend Engineers", "2.0 FTE", "سایت عمومی، پنل مشتری، Checkout، Admin و دسترسی پذیری"),
        ("QA Automation Engineer", "1.0 FTE از S2", "E2E، Contract، regression، webhook replay، performance و UAT support"),
        ("DevOps/SRE", "0.5 FTE", "محیط ها، CI/CD، secrets، monitoring، backup، rollback و security baseline"),
        ("Integration Engineer", "0.5 تا 1.0 FTE", "Gateway، CRM، SMS/Email و Supplier adapters"),
        ("مالی، حقوقی و تیم بررسی", "پاره وقت", "Policy، Terms، SOP، UAT واقعی، reconciliation و Pilot"),
    ], widths=[1.55, 1.25, 4.1], font_size=8.2)
    add_heading(doc, "3.1 سبک معماری", 2)
    add_para(doc, "برای MVP، معماری پیشنهادی یک Modular Monolith با Workerهای رویدادمحور است. این انتخاب سرعت تحویل و اتمی بودن تراکنش های مالی را حفظ می کند، اما مرزهای دامنه را از ابتدا جدا نگه می دارد تا Payment، Installment، Supplier Adapter یا CRM در آینده قابل استخراج باشند.", size=10.5)
    add_table(doc, ["لایه", "پیاده سازی پیشنهادی", "دلیل"], [
        ("Web و پنل ها", "Next.js یا معادل SSR با TypeScript، RTL و Mobile-first", "SEO، عملکرد سایت عمومی و تجربه پنل"),
        ("API و دامنه", "Backend TypeScript ماژولار؛ REST/OpenAPI و validation سمت سرور", "قرارداد قابل تست و جلوگیری از منطق مالی در Client"),
        ("داده", "PostgreSQL؛ مبلغ integer در کوچک ترین واحد پولی؛ migration نسخه دار", "صحت مالی، ACID و گزارش پذیری"),
        ("Cache و Queue", "Redis برای cache/rate limit و Queue/Worker برای eventهای بیرونی", "پایداری CRM، Notification و retry"),
        ("فایل حساس", "Object Storage خصوصی، رمزنگاری، malware scan و signed URL کوتاه مدت", "محافظت از چک و مدارک"),
        ("مشاهده پذیری", "Correlation ID، structured logs، error tracking، metrics و alert", "پشتیبانی عملیاتی و ردگیری تراکنش"),
        ("توزیع", "CDN فقط برای فایل عمومی؛ Dev/Staging/Prod جدا؛ CI/CD و IaC", "عملکرد، rollback و امنیت محیط"),
    ], widths=[1.3, 3.05, 2.55], font_size=8.2)

    add_heading(doc, "4. معماری دامنه و مرزهای تراکنش", 1)
    add_table(doc, ["ماژول", "مسئولیت", "داده های کلیدی", "وابستگی بیرونی"], [
        ("Identity و RBAC", "ثبت نام، ورود، profile، نقش و مجوز منبع محور", "User، Role، Session", "Email/SMS"),
        ("CMS و Catalog", "پکیج، مقصد، محتوای SEO، بلاگ، FAQ و رسانه", "Product، Package، Content", "Object Storage/CDN"),
        ("Search و Discovery", "فیلتر کاتالوگ و صفحه جزئیات", "Search index، Filter", "Supplier Search در Phase بعد"),
        ("Quote و Order", "استعلام، اطلاعات مسافر، Draft، Snapshot و state order", "Lead، Quote، Order، Traveler", "CRM، Supplier"),
        ("Payment", "Cash، Down Payment، intent، webhook، invoice و reconciliation", "PaymentIntent، Transaction", "Gateway"),
        ("Installment", "Eligibility، policy، calculator، snapshot، schedule و status", "Plan، Installment، PolicyVersion", "Gateway، Notification"),
        ("Documents و Review", "بارگذاری چک، access control، queue، decision و SOP", "ChequeDocument، ReviewCase", "Object Storage"),
        ("Issuance و Booking", "Issue gate، reservation، voucher/ticket/contract و recovery", "Authorization، Booking، IssuedDocument", "Supplier"),
        ("CRM و Notification", "Outbox، mapping، retry، delivery و template version", "OutboxEvent، ExternalRef", "CRM، SMS/Email"),
        ("Admin و Analytics", "عملیات، policy، retry، گزارش و funnel", "AuditEvent، MetricEvent", "BI/Analytics"),
    ], widths=[1.15, 2.75, 1.7, 1.3], font_size=7.75)
    add_heading(doc, "4.1 قواعد تراکنش و یکپارچگی", 2)
    add_bullets(doc, [
        "Order، InstallmentPlan، ReviewDecision، PaymentIntent، IssuanceAuthorization، AuditEvent و OutboxEvent در تراکنش داخلی پایگاه داده ثبت می شوند.",
        "درگاه، CRM، تامین کننده و سرویس اعلان بخشی از تراکنش پایگاه داده نیستند؛ از Outbox، Queue، Retry با backoff و Dead Letter Queue استفاده می شود.",
        "هر Payment Intent دارای idempotency key، amount Snapshot، نوع پرداخت و provider transaction id است. Callback/Webhook باید امضا، مبلغ، شناسه مرجع و وضعیت قبلی را بررسی کند.",
        "Snapshot اقساط پس از ثبت قابل تغییر نیست. تغییر ماه، مبلغ، policy یا Terms پس از تایید باید به Plan جدید یا version جدید منجر شود، نه ویرایش رکورد گذشته.",
        "صدور فقط با شرط Cheque Approved و در صورت D بزرگ تر از صفر، Down Payment Succeeded مجاز است. IssuanceAuthorization یکتا و دارای lock هم زمانی است.",
        "تغییر قیمت یا ظرفیت بعد از دوره بررسی، Plan قبلی را تغییر نمی دهد؛ revalidation انجام می شود و در صورت تغییر مالی، پذیرش و Snapshot جدید لازم است.",
    ])

    page_break(doc)
    add_heading(doc, "5. ساختار شکست کار WBS", 1)
    add_para(doc, "هر workstream مالک، خروجی قابل تست و وابستگی مشخص دارد. آیتم ها در ابزار مدیریت کار به Epic، Feature، Story و Task شکسته می شوند. تخمین نهایی بعد از طراحی و دسترسی Sandbox انجام می شود.", size=10.5)
    add_table(doc, ["Epic", "محتوای اجرا", "خروجی قابل تحویل", "وابستگی", "مالک"], [
        ("E01 سیاست و Governance", "Policy مالی، legal terms، SOP، RBAC، data retention و decision log", "ADRهای مصوب و acceptance rules", "Business/Legal", "PO + Legal"),
        ("E02 Foundation", "Repo، coding standards، CI/CD، environments، secrets، migrations، observability", "Dev/Staging/Prod آماده و monitorable", "E01", "Tech Lead + DevOps"),
        ("E03 UX و Design System", "IA، RTL/mobile-first، component library، prototype و usability test", "Figma/Spec و UX acceptance", "E01", "UX/UI"),
        ("E04 CMS و سایت عمومی", "Pages، catalog، blog، FAQ، gallery، SEO، media optimization", "محتوای قابل مدیریت و سایت responsive", "E02,E03", "Frontend + CMS"),
        ("E05 Auth و مشتری", "Signup/login/reset، profile، dashboard، notifications و permissions", "پنل مشتری امن", "E02,E03", "Full stack"),
        ("E06 Quote و Order", "استعلام، Lead، traveler، price snapshot، order state و admin operations", "چرخه استعلام و سفارش", "E02,E03", "Backend + Frontend"),
        ("E07 Cash Payment", "Intent، redirect، callback/webhook، invoice، refund skeleton و reconciliation", "پرداخت نقدی idempotent", "Gateway sandbox,E06", "Backend + Integration"),
        ("E08 Installment Core", "Eligibility، calculator، policy version، terms acceptance و immutable snapshot", "پیش نویس اقساط قابل تست", "E01,E06", "Backend + Frontend"),
        ("E09 Documents و Review", "Upload، scan، private storage، review queue، approve/reject/correct، audit", "SOP دیجیتال بررسی چک", "E01,E02,E08", "Backend + Admin"),
        ("E10 Down Payment و Issuance", "Down payment، gate، supplier booking/issue، recovery و schedule", "سه مسیر نقدی/تمام اقساطی/ترکیبی", "E07,E09,D-04", "Backend + Operations"),
        ("E11 CRM و Notification", "Event catalog، outbox، mapping، template، retry و dashboard", "Sync قابل مشاهده و قابل بازیابی", "CRM/SMS contract", "Integration"),
        ("E12 QA و Release", "Test automation، security، performance، UAT، pilot، training و rollback", "Release candidate و Runbook", "تمام Epicها", "QA + DevOps + Ops"),
    ], widths=[0.68, 2.72, 1.7, 1.0, 1.0], font_size=7.35)

    add_heading(doc, "5.1 بک لاگ فنی ماژول اقساط", 2)
    add_table(doc, ["شناسه", "Story یا Task", "پذیرش فنی"], [
        ("INS-01", "پیاده سازی Policy Engine تنظیم پذیر برای category، supplier، amount، term و min D", "Eligibility فقط سمت سرور؛ policy version در Snapshot ذخیره شود"),
        ("INS-02", "Calculator مالی برای P، D، A، n، r، F، I و T", "نتیجه نسخه دار؛ rounding فقط در قسط آخر؛ تست مرزی"),
        ("INS-03", "Terms acceptance و ثبت نسخه متن شرایط", "بدون پذیرش ثبت درخواست ممکن نیست؛ hash/version ذخیره شود"),
        ("INS-04", "Document upload امن و virus scan", "JPG/PNG/PDF allow-list، size policy، storage private و signed URL"),
        ("INS-05", "Review queue و تصمیم کارشناس", "Approve/Reject/Correction با علت مشتری و internal note جدا، Audit کامل"),
        ("INS-06", "State machine و transition guard", "transition غیرمجاز fail شود؛ retry فرم یک پرونده فعال بسازد"),
        ("INS-07", "Down Payment intent و webhook", "D>0 فقط پس از approval؛ replay transaction بدون side effect"),
        ("INS-08", "Issue authorization و supplier action", "یک authorization موثر؛ صدور دوباره غیرممکن؛ failure recovery case"),
        ("INS-09", "Installment schedule و پنل مشتری", "تعداد قسط برابر term؛ جمع اقساط برابر A+F؛ نمایش سررسید و status"),
        ("INS-10", "CRM/Notification/Audit event catalog", "رویدادهای ثبت، review، payment، ready-to-issue، issue و due date replayable"),
    ], widths=[0.72, 3.75, 2.65], font_size=8.15)

    page_break(doc)
    add_heading(doc, "6. نقشه راه و اسپرینت های اجرای MVP", 1)
    add_para(doc, "تخمین زیر یک Baseline برای تیم پیشنهادی است. هر اسپرینت با Demo، تست خودکار جدید، گزارش کیفیت و بازبینی ریسک بسته می شود. UX، DevOps، محتوا و Test automation در ردیف های موازی ادامه دارند.", size=10.4)
    if ROADMAP_PNG.exists():
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        roadmap_shape = p.add_run().add_picture(str(ROADMAP_PNG), width=Inches(6.85))
        roadmap_shape._inline.docPr.set("title", "نقشه راه MVP قسطی روو")
        roadmap_shape._inline.docPr.set("descr", "نقشه راه 14 اسپرینتی برای پیاده سازی MVP قسطی روو")
        cap = doc.add_paragraph()
        set_rtl(cap)
        cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_run_font(cap.add_run("شکل 1 - نقشه راه مبنای MVP در 14 اسپرینت"), size=9, color="475569")
    add_table(doc, ["اسپرینت", "تمرکز", "موارد اجرا", "گیت خروج"], [
        ("S0", "تصمیم و Discovery", "D-01 تا D-08، personas، workflow، ADR، data/event contract، vendor checklist", "Policy و مالکیت ها مصوب"),
        ("S1", "Foundation", "Repo، CI/CD، Dev/Staging، auth skeleton، RBAC، audit، secrets، monitoring baseline", "Deploy امن به Staging"),
        ("S2", "UX و Schema", "Design system، IA، database schema، CMS model، API conventions و threat model", "UX و data model تایید"),
        ("S3", "سایت و Catalog", "home، destinations، packages، search/filter، media optimization، blog/FAQ/contact و SEO base", "سایت عمومی demo-ready"),
        ("S4", "Lead و Customer", "inquiry، CRM lead outbox، signup/login، customer dashboard اولیه و admin content", "Lead end-to-end در CRM"),
        ("S5", "Order و Cash", "traveler، draft order، price snapshot، cash intent، gateway callback/webhook، receipt و admin payments", "Cash success/fail/replay pass"),
        ("S6", "Installment Core", "eligibility، policy matrix، calculator، terms، immutable plan snapshot و checkout UX", "Formula/edge tests pass"),
        ("S7", "Cheque و Review", "private storage، upload، scan، review queue، correction/reject/approve، audit و RBAC", "Review workflow UAT pass"),
        ("S8", "Down Payment", "payment after approval، webhook، expiry، retry، reconciliation و notifications", "D>0 path E2E pass"),
        ("S9", "Issuance و Schedule", "issue gate، supplier/manual booking adapter، recovery، documents، schedule و customer view", "D=0/D>0 issue gate pass"),
        ("S10", "CRM و Operations", "full event mapping، retry/DLQ، template notifications، admin reports و support context", "Ops dashboard and sync recovery"),
        ("S11", "Hardening", "contract/E2E/security/performance/browser/accessibility tests، migration/backup restore", "Release candidate"),
        ("S12", "Pilot محدود", "1 تا 2 category، کاربران/عملیات محدود، daily reconciliation، training و feedback", "Pilot exit report"),
        ("S13", "Launch و Hypercare", "Go/No-Go، deploy، monitoring، incident cadence، KPI baseline و backlog stabilization", "Public launch acceptance"),
    ], widths=[0.65, 1.35, 3.6, 1.35], font_size=7.45)
    add_small_note(doc, "تغییر در زمان بندی: اضافه شدن هر Supplier API رزرو مستقیم، پس از آماده بودن Contract و Sandbox، به طور معمول 2 تا 4 اسپرینت توسعه و تست قراردادی مستقل نیاز دارد. این افزایش باید به Release بعد منتقل شود تا Pilot اقساط متوقف نشود.")

    add_heading(doc, "6.1 وابستگی های مسیر بحرانی", 2)
    add_table(doc, ["وابستگی", "باید قبل از", "چرا حیاتی است", "راهکار در صورت تاخیر"], [
        ("Policy مالی و حقوقی", "S6", "Calculator، Terms، Review و Issue Gate بدون آن قابل پیاده سازی معتبر نیست", "فعال سازی محدود به Draft فقط؛ عدم Pilot اقساط"),
        ("Gateway Sandbox و webhook", "S5 و S8", "Cash/Down Payment و replay test به contract provider نیاز دارد", "mock adapter تا قرارداد؛ عدم انتشار payment"),
        ("CRM API و field mapping", "S4", "Lead و عملیات فروش باید قابل پیگیری باشند", "Outbox store و export دستی موقت با تایید Business"),
        ("Storage و security policy", "S7", "فایل چک حساس است و بدون private access نباید پذیرفته شود", "عدم فعال سازی cheque upload"),
        ("تعریف Issue/Hold", "S9", "صدور و supplier booking نیازمند guardهای روشن است", "رزرو صرفاً manual recovery؛ عدم صدور خودکار"),
        ("Content و تصاویر", "S3", "محتوای واقعی برای usability و SEO لازم است", "seed content موقت با تایید Marketing"),
    ], widths=[1.55, 0.9, 2.85, 1.65], font_size=8.0)

    page_break(doc)
    add_heading(doc, "7. برنامه یکپارچه سازی و قرارداد API", 1)
    add_table(doc, ["یکپارچه سازی", "کارهای پیاده سازی", "تست اجباری", "مالک"], [
        ("Gateway", "Adapter، PaymentIntent، signing، webhook handler، reconciliation و refund skeleton", "success/fail/cancel/replay/amount mismatch/signature invalid", "Backend + Finance"),
        ("CRM", "Event catalog، mapping، external reference، outbox worker، retry/DLQ و retry admin", "new customer/lead/order/payment/review/duplicate/sync failure", "Integration + Sales"),
        ("SMS/Email", "template version، preference، delivery status و retry", "template rendering، failure/retry، no sensitive leakage", "Integration + Support"),
        ("Object Storage", "private bucket، scan، signed url، lifecycle و retention", "unauthorized access، expired URL، malware/format/size", "Backend + Security"),
        ("Supplier API", "Adapter interface، quote/availability/booking/issue/cancel، error mapping و circuit breaker", "auth/timeout/reprice/booking idempotency/cancel", "Integration + Operations"),
        ("Analytics", "event schema، consent، dashboard feeds و data quality", "event completeness، no PII leakage، funnel consistency", "Product + Data"),
    ], widths=[1.12, 2.95, 2.0, 0.9], font_size=7.85)
    add_heading(doc, "7.1 حداقل APIهای داخلی", 2)
    add_table(doc, ["دامنه", "Endpoint یا Contract", "قانون مهم"], [
        ("Eligibility", "GET /installments/eligibility?orderId", "نتیجه فقط server-side و وابسته به policy version"),
        ("Calculator", "POST /installments/preview", "P از order snapshot خوانده شود؛ D و n validate شوند"),
        ("Plan", "POST /installment-plans و GET /installment-plans/{id}", "Snapshot immutable و idempotent create"),
        ("Documents", "POST /installment-plans/{id}/documents و GET list", "فایل private، metadata و review round"),
        ("Review", "POST /admin/reviews/{id}/decision", "approve/reject/correct با permission و Audit"),
        ("Down Payment", "POST /installment-plans/{id}/down-payment-intent", "فقط approved و D>0"),
        ("Gateway Webhook", "POST /payments/webhooks/{provider}", "signature، amount و idempotency check"),
        ("Issuance", "POST /orders/{id}/issue-authorization", "guard تمام شروط و lock هم زمانی"),
        ("CRM Outbox", "worker contract + retry admin", "transaction اصلی را block نکند"),
    ], widths=[1.2, 3.15, 2.62], font_size=8.15)

    add_heading(doc, "8. برنامه کیفیت، امنیت و پذیرش", 1)
    add_table(doc, ["لایه تست", "سناریوهای لازم", "زمان اجرا", "گیت"], [
        ("Unit و Domain", "formula، rounding، policy eligibility، state transition، guard صدور", "هر PR", "coverage/negative tests pass"),
        ("API Integration", "validation، auth/RBAC، transaction rollback، migration", "S2 به بعد", "contract stable"),
        ("Gateway", "success/fail/cancel/webhook replay/signature/amount mismatch/refund path", "S5 و S8", "reconciliation sample pass"),
        ("CRM", "push/pull، duplicate، timeout، retry/DLQ/manual retry و field mapping", "S4 و S10", "outbox observable"),
        ("Supplier", "auth، availability، price revalidation، booking retry، error mapping", "هر adapter", "contract test pass"),
        ("E2E", "cash، D=0، D>0، correction/reject، expiry، supplier failure و customer visibility", "S9 به بعد", "critical path pass"),
        ("Security", "OWASP، RBAC، CSRF/XSS/SQLi، rate limit، secret scan، signed URL", "S1 سپس S11", "no critical/high unresolved"),
        ("Performance", "homepage under 3 seconds in agreed normal condition، search، admin queue و upload", "S11", "performance gate pass"),
        ("Accessibility/Compatibility", "RTL، keyboard، label، contrast، Chrome/Firefox/Safari/Edge/iOS/Android", "S3 به بعد", "UAT checklist pass"),
        ("UAT و Pilot", "واقعی با فروش، مالی، پشتیبانی و مشتری آزمایشی", "S12", "signed Pilot exit"),
    ], widths=[1.25, 3.35, 1.08, 1.3], font_size=7.75)
    add_heading(doc, "8.1 معیارهای پذیرش غیرقابل مذاکره", 2)
    add_bullets(doc, [
        "هیچ صدوری بدون تایید نهایی چک و در حالت ترکیبی بدون پرداخت موفق پیش پرداخت انجام نمی شود.",
        "Webhook یا ارسال مجدد فرم، Payment، Schedule، Invoice یا IssuanceAuthorization تکراری ایجاد نمی کند.",
        "تغییر policy ادمین، Plan ثبت شده و تعهد مالی گذشته را تغییر نمی دهد.",
        "کاربر یا نقش غیرمجاز به چک، signed URL، یادداشت داخلی یا داده حساس مالی دسترسی ندارد.",
        "شکست CRM یا Notification تراکنش اصلی را rollback نمی کند، اما از طریق outbox/DLQ قابل مشاهده و retry است.",
        "در صورت تغییر قیمت/ظرفیت بعد از بررسی، صدور مسدود و درخواست جدید با پذیرش جدید ساخته می شود.",
        "تمام اقدام های حساس شامل مشاهده سند، تصمیم، پرداخت، صدور، لغو و تغییر policy در Audit ثبت می شوند.",
    ])

    page_break(doc)
    add_heading(doc, "9. گیت های انتشار و آمادگی عملیاتی", 1)
    add_table(doc, ["گیت", "شرط ورود", "معیار قبولی", "تصمیم"], [
        ("G0 - Policy Ready", "تصمیم های D-01 تا D-08 draft شده", "مالی/حقوقی/عملیات امضا کرده اند و Terms نسخه دارد", "شروع Foundation"),
        ("G1 - Foundation Ready", "Dev/Staging و CI/CD ایجاد شده", "RBAC، Audit، secrets، backup، monitoring و migration تست شده", "شروع Feature development"),
        ("G2 - Cash Ready", "Cash checkout در Staging", "success/fail/replay/reconciliation pass و CRM event موجود", "ورود Pilot نقدی"),
        ("G3 - Installment Ready", "Calculator، Review و Down Payment پیاده شده", "D=0 و D>0، reject/correct/expiry و issue gate pass", "ورود Pilot اقساط محدود"),
        ("G4 - Pilot Exit", "Pilot با دسته های محدود انجام شده", "SLA بررسی، اختلاف مالی، خطای sync و feedback در حد مصوب", "Go/No-Go عمومی"),
        ("G5 - Public Launch", "Runbook، آموزش، on-call، rollback و KPI dashboard فعال", "بدون defect بحرانی و تایید ذی نفعان", "انتشار عمومی"),
    ], widths=[1.2, 2.0, 2.75, 1.02], font_size=8.1)
    add_heading(doc, "9.1 Runbook و کنترل روزانه Pilot", 2)
    add_bullets(doc, [
        "بازبینی روزانه صف بررسی چک: حجم، سن پرونده، SLA، علت اصلاح/رد و پرونده های بدون مالک.",
        "Reconciliation روزانه Gateway: PaymentIntent، تراکنش موفق، callback/webhook، مبلغ و اختلاف ها.",
        "بازبینی Outbox و CRM: retryها، DLQ، event lag، رکوردهای تکراری و failureهای mapping.",
        "بازبینی صدور: درخواست های Ready-to-Issue، supplier failures، recovery cases و اسناد تحویل شده.",
        "بازبینی امنیت: signed URLهای استفاده شده، دسترسی نقش حساس، خطاهای authorization و exceptionهای rate limit.",
        "جلسه کوتاه Hypercare: Incidentها، KPI، تغییرات policy، تصمیم rollback یا ادامه و backlog اصلاحی.",
    ])

    add_heading(doc, "10. ریسک ها و پاسخ اجرایی", 1)
    add_table(doc, ["ریسک", "احتمال / اثر", "نشانه زودهنگام", "پاسخ و مالک"], [
        ("تاخیر policy حقوقی/مالی", "بالا / بحرانی", "D-01 تا D-05 بدون امضا در S1", "Timebox تصمیم؛ ساخت shell بدون فعال سازی اقساط؛ PO/Legal"),
        ("عدم آماده بودن Gateway/CRM", "متوسط / بحرانی", "Sandbox/credential یا contract ناقص", "Adapter mock، backlog integration جدا، owner بیزنس"),
        ("پیچیدگی API تامین کننده", "بالا / بالا", "عدم وجود Sandbox یا instability", "MVP استعلام محور؛ adapter جدا و Contract Test"),
        ("مغایرت مالی یا webhook تکراری", "متوسط / بحرانی", "transaction mismatch/replay", "idempotency، reconciliation روزانه و kill switch"),
        ("افشای چک یا داده حساس", "کم تا متوسط / بحرانی", "public URL یا access anomaly", "private storage، RBAC، signed URL، audit و security review"),
        ("عدم رعایت SLA بررسی", "متوسط / بالا", "queue age و reassignment بالا", "dashboard، owner rotation و ظرفیت عملیات"),
        ("تغییر قیمت/ظرفیت پس از بررسی", "بالا / بالا", "supplier reprice/failure", "revalidate، acceptance مجدد و policy Hold"),
        ("Scope creep", "بالا / متوسط", "ورود قابلیت های Phase 2 به Sprint", "release boundary و Change Control Board"),
        ("کیفیت محتوا یا SEO ضعیف", "متوسط / متوسط", "محتوای ناقص در S3", "content checklist و owner Marketing"),
        ("عدم آمادگی Pilot operations", "متوسط / بحرانی", "UAT بدون داده واقعی یا runbook", "dry run، آموزش، acceptance و Go/No-Go"),
    ], widths=[1.55, 1.0, 2.0, 2.45], font_size=7.75)

    page_break(doc)
    add_heading(doc, "11. شاخص ها، گزارش دهی و کنترل پروژه", 1)
    add_table(doc, ["حوزه", "KPI یا Signal", "منبع رویداد", "کاربرد"], [
        ("جذب", "بازدید، منبع ترافیک، رتبه SEO، ثبت نام خبرنامه", "Web analytics/CMS", "بهینه سازی کانال های جذب"),
        ("تعامل", "نرخ استفاده از جستجو، بازدید جزئیات، علاقه مندی، تعامل چت", "Product events", "اصلاح UX و محتوا"),
        ("تبدیل", "نرخ استعلام، رزرو، تکمیل پرداخت و رهاسازی checkout", "Order/Payment events", "کاهش افت قیف"),
        ("اقساط", "نرخ انتخاب، تکمیل درخواست، تایید چک، زمان بررسی، موفقیت پیش پرداخت", "Installment/Review/Payment", "کنترل عملیات و policy"),
        ("عملیات", "API error، CRM lag، payment error، queue age، supplier failure", "Observability/Outbox", "پایداری و on-call"),
        ("مالی", "ارزش سفارش اقساطی، اختلاف reconciliation، refund/cancel rate", "Payment/Finance reports", "صحت درآمد و ریسک"),
        ("رضایت", "NPS، امتیاز پشتیبانی، نرخ شکایت و رزرو مجدد", "Survey/Ticket/CRM", "کیفیت سرویس"),
    ], widths=[1.02, 2.55, 1.72, 1.72], font_size=8.05)
    add_heading(doc, "11.1 ریتم مدیریت پروژه", 2)
    add_table(doc, ["جلسه", "تناوب", "خروجی"], [
        ("Daily Delivery", "روزانه، 15 دقیقه", "موانع، ریسک integration و برنامه روز"),
        ("Backlog Refinement", "هفته ای", "Storyهای آماده، acceptance criteria و تخمین"),
        ("Sprint Planning", "هر دو هفته", "Sprint Goal، capacity و dependency commitments"),
        ("Demo و Quality Review", "پایان هر Sprint", "Demo قابل مشاهده، Test report، defect decision"),
        ("Steering Committee", "هفته ای در S0-S3 و سپس دو هفته ای", "تصمیم policy، vendor، scope و Go/No-Go"),
        ("Pilot Operations Review", "روزانه در S12-S13", "SLA، reconciliation، incident و backlog stabilization"),
    ], widths=[2.05, 1.65, 3.3], font_size=8.5)

    add_heading(doc, "12. معیار تکمیل کار", 1)
    add_bullets(doc, [
        "Story به acceptance criteria تعریف شده، طراحی UI/UX تاییدشده و API contract version شده منطبق است.",
        "کد review شده، testهای unit/integration لازم را دارد و migration/rollback آن در Staging تست شده است.",
        "پیام خطا، دسترسی پذیری پایه، RTL/mobile، logging، metrics و correlation id برای مسیرهای عملیاتی رعایت شده اند.",
        "داده حساس در log، analytics، CRM غیرمجاز، اعلان یا screenshot تست وجود ندارد.",
        "برای integrationها contract test و برای Payment/Issuance testهای replay و concurrency وجود دارد.",
        "Runbook و dashboard عملیاتی برای قابلیت هایی که در Pilot فعال می شوند به روز شده اند.",
        "Product Owner، QA و مالک عملیات در Demo آن را پذیرش کرده اند و defect بحرانی باز وجود ندارد.",
    ])

    add_heading(doc, "13. اقدامات فوری بعد از تصویب برنامه", 1)
    add_bullets(doc, [
        "برگزاری کارگاه تصمیم گیری S0 با Product، مالی، حقوقی، فروش، عملیات و Tech Lead برای بسته شدن D-01 تا D-08.",
        "انتخاب یک دسته محصول و یک تامین کننده یا مسیر کاملاً استعلام محور برای Pilot؛ همزمان APIهای متعدد را شرط راه اندازی نکنید.",
        "دریافت Sandbox، webhook specification و مسئول فنی Gateway/CRM پیش از ورود به S1.",
        "ایجاد Epicها و Storyهای E01 تا E12 در ابزار مدیریت پروژه و اتصال هر Story به معیار پذیرش این سند.",
        "شروع UX با Checkout نقدی و اقساط، پنل مشتری و صف بررسی ادمین؛ سپس توسعه APIها بر اساس contract تاییدشده.",
    ])

    footer = sec.footer
    p = footer.paragraphs[0]
    set_rtl(p)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run_font(p.add_run("برنامه پیاده سازی قسطی روو | مبنا: PRD نسخه 1.0"), size=8, color="64748B")
    doc.core_properties.title = "برنامه پیاده سازی قسطی روو"
    doc.core_properties.subject = "Implementation Plan برای MVP پلتفرم رزرو و خرید اقساطی خدمات سفر"
    doc.core_properties.author = "تیم محصول قسطی روو"
    doc.save(OUT_DOCX)


if __name__ == "__main__":
    make_roadmap_svg()
    create_docx()
    print("implementation plan docx and roadmap svg created")
