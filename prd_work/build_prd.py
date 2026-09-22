from __future__ import annotations

from copy import deepcopy
from pathlib import Path

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


WORK_DIR = Path(r"C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo\prd_work")
REFERENCE_DOCX = WORK_DIR / "reference_snapshot.docx"
FINAL_DOCX = Path(r"C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo\PRD_قسطی_روو.docx")
REFERENCE_HASH = "93B76B73EEEA9812BA911504DE879CB2D4714CF55C5CDE0B4C94BEBB25FF9F9B"

FONT = "Times New Roman"
TEXT_COLOR = "1A1A1A"
BORDER_COLOR = "D9D9D9"
HEADER_FILL = "D9EAF7"
ALT_FILL = "F7FAFC"


def set_rtl(paragraph):
    p_pr = paragraph._p.get_or_add_pPr()
    bidi = p_pr.find(qn("w:bidi"))
    if bidi is None:
        bidi = OxmlElement("w:bidi")
        p_pr.append(bidi)


def set_run_font(run, size_pt: float, bold: bool = False):
    run.font.name = FONT
    run.font.size = Pt(size_pt)
    run.font.bold = bold
    run.font.color.rgb = RGBColor.from_string(TEXT_COLOR)
    r_pr = run._element.get_or_add_rPr()
    r_fonts = r_pr.rFonts
    if r_fonts is None:
        r_fonts = OxmlElement("w:rFonts")
        r_pr.insert(0, r_fonts)
    r_fonts.set(qn("w:ascii"), FONT)
    r_fonts.set(qn("w:hAnsi"), FONT)
    r_fonts.set(qn("w:eastAsia"), FONT)
    r_fonts.set(qn("w:cs"), FONT)


def clear_paragraph(paragraph):
    for child in list(paragraph._p):
        if child.tag != qn("w:pPr"):
            paragraph._p.remove(child)


def replace_paragraph(paragraph, text: str):
    source_r_pr = None
    if paragraph.runs and paragraph.runs[0]._r.rPr is not None:
        source_r_pr = deepcopy(paragraph.runs[0]._r.rPr)
    clear_paragraph(paragraph)
    run = paragraph.add_run(text)
    if source_r_pr is not None:
        run._r.insert(0, source_r_pr)
    else:
        set_run_font(run, 13.5)
    set_rtl(paragraph)
    return paragraph


def make_paragraph(doc, text: str = "", level: str = "body"):
    p = doc.add_paragraph()
    set_rtl(p)
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.line_spacing = 1.0
    if level == "major":
        p.paragraph_format.space_before = Pt(16.8)
        p.paragraph_format.space_after = Pt(5)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        set_run_font(run, 24, bold=True)
    elif level == "sub":
        p.paragraph_format.space_before = Pt(16.8)
        p.paragraph_format.space_after = Pt(5)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        set_run_font(run, 18, bold=True)
    elif level == "minor":
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_with_next = True
        run = p.add_run(text)
        set_run_font(run, 15, bold=True)
    else:
        p.paragraph_format.space_before = Pt(12)
        p.paragraph_format.space_after = Pt(12)
        run = p.add_run(text)
        set_run_font(run, 13.5)
    return p


def body(doc, text: str):
    return make_paragraph(doc, text, "body")


def bullet(doc, text: str):
    return body(doc, f"- {text}")


def set_cell_shading(cell, fill: str):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)
    shd.set(qn("w:val"), "clear")


def set_cell_margins(cell, top=90, start=110, bottom=90, end=110):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for side, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{side}"))
        if node is None:
            node = OxmlElement(f"w:{side}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_cell_border(cell, color=BORDER_COLOR, size="6"):
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = qn(f"w:{edge}")
        element = borders.find(tag)
        if element is None:
            element = OxmlElement(f"w:{edge}")
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), size)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def set_cell_text(cell, text: str, *, header: bool = False, center: bool = False):
    p = cell.paragraphs[0]
    clear_paragraph(p)
    set_rtl(p)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER if center else WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.space_before = Pt(1)
    p.paragraph_format.space_after = Pt(1)
    p.paragraph_format.line_spacing = 1.0
    run = p.add_run(text)
    set_run_font(run, 11.5, bold=header)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    set_cell_margins(cell)
    set_cell_border(cell)
    if header:
        set_cell_shading(cell, HEADER_FILL)


def set_cell_width(cell, width_inches: float):
    cell.width = Inches(width_inches)
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_w = tc_pr.find(qn("w:tcW"))
    if tc_w is None:
        tc_w = OxmlElement("w:tcW")
        tc_pr.append(tc_w)
    tc_w.set(qn("w:w"), str(int(width_inches * 1440)))
    tc_w.set(qn("w:type"), "dxa")


def add_table(doc, headers, rows, widths):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Normal Table"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for index, header in enumerate(headers):
        set_cell_width(table.rows[0].cells[index], widths[index])
        set_cell_text(table.rows[0].cells[index], header, header=True, center=True)
    for row_index, row_values in enumerate(rows):
        row = table.add_row()
        for index, value in enumerate(row_values):
            cell = row.cells[index]
            set_cell_width(cell, widths[index])
            set_cell_text(cell, str(value), center=(index == 0))
            if row_index % 2 == 1:
                set_cell_shading(cell, ALT_FILL)
    table.rows[0]._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
    after = doc.add_paragraph()
    set_rtl(after)
    after.paragraph_format.space_before = Pt(3)
    after.paragraph_format.space_after = Pt(6)
    return table


def update_reference_content(doc):
    paragraphs = doc.paragraphs

    # Title block and product/version metadata.
    replace_paragraph(paragraphs[0], "سند نیازمندی های محصول")
    try:
        title_style = doc.styles["Title"]
    except KeyError:
        title_style = doc.styles.add_style("Title", WD_STYLE_TYPE.PARAGRAPH)
        title_style.base_style = doc.styles["Normal"]
        title_style.font.name = FONT
        title_style.font.size = Pt(24)
        title_style.font.bold = True
        title_style.font.color.rgb = RGBColor.from_string(TEXT_COLOR)
    paragraphs[0].style = title_style
    paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    for run in paragraphs[0].runs:
        set_run_font(run, 24, bold=True)
    replace_paragraph(paragraphs[1], "قسطی روو پلتفرم رزرو و خرید اقساطی خدمات سفر")

    metadata = doc.tables[0]
    for row in metadata.rows:
        key = row.cells[0].text.strip()
        if key == "نام محصول":
            set_cell_text(row.cells[1], "قسطی روو پلتفرم رزرو و خرید اقساطی خدمات سفر")
        elif key == "نسخه":
            set_cell_text(row.cells[1], "v1.0")
        elif key == "تاریخ":
            set_cell_text(row.cells[1], "۲۱ سپتامبر ۲۰۲۶")
        elif key == "تهیه شده برای":
            set_cell_text(row.cells[1], "قسطی روو")
        elif key == "وضعیت":
            set_cell_text(row.cells[1], "پیش نویس برای تایید کسب و کار")

    history = doc.tables[1]
    set_cell_text(history.rows[1].cells[0], "0.1")
    set_cell_text(history.rows[1].cells[1], "۲۱ سپتامبر ۲۰۲۶")
    set_cell_text(history.rows[1].cells[2], "تیم محصول")
    set_cell_text(history.rows[1].cells[3], "ایجاد ساختار قسطی روو بر پایه الزامات پلتفرم سفر")
    set_cell_text(history.rows[2].cells[0], "1.0")
    set_cell_text(history.rows[2].cells[1], "۲۱ سپتامبر ۲۰۲۶")
    set_cell_text(history.rows[2].cells[2], "تیم محصول")
    set_cell_text(history.rows[2].cells[3], "PRD کامل با خرید نقدی و اقساطی، بررسی چک و کنترل صدور")

    replace_paragraph(
        paragraphs[7],
        "هدف از این پروژه طراحی و توسعه قسطی روو، یک وب سایت و پلتفرم رزرو خدمات سفر است که به کاربران اجازه می دهد خدمات مسافرتی را مرور کنند، محصولات سفر را جستجو و رزرو نمایند، درخواست استعلام قیمت ثبت کنند، خریدهای خود را مدیریت کرده و از طریق چت بات یا سیستم چت زنده با پشتیبانی در ارتباط باشند. در مرحله تسویه حساب، کاربر واجد شرایط می تواند بین پرداخت نقدی، پرداخت ترکیبی پیش پرداخت و اقساط، یا پرداخت کاملا اقساطی انتخاب کند.",
    )
    replace_paragraph(
        paragraphs[24],
        "این سیستم شامل یک وب سایت مخصوص مشتری، یک پنل مشتری، یک پنل ادمین و بک اند، ادغام درگاه پرداخت، پشتیبانی چت بات، اعلان های ایمیلی و همگام سازی CRM خواهد بود. ماژول خرید اقساطی شامل انتخاب مدت بازپرداخت، محاسبه کارمزد، ثبت پیش پرداخت، بارگذاری و بررسی چک و کنترل مرحله صدور یا چاپ نیز بخشی از سیستم است.",
    )
    replace_paragraph(
        paragraphs[35],
        "قسطی روو با ایجاد یک پلتفرم دیجیتال متمرکز سفر که تجربه مشتری را بهبود می بخشد، عملیات فروش را خودکار می کند و وب سایت را به APIهای خارجی و CRM شرکت متصل می سازد، این مشکلات را حل خواهد کرد. این محصول همچنین مانع پرداخت یک جای هزینه سفر را با یک فرایند شفاف و کنترل شده خرید اقساطی کاهش می دهد.",
    )
    replace_paragraph(
        paragraphs[39],
        "ساخت یک پلتفرم حرفه ای قسطی روو با طراحی مدرن، قابل اعتماد و متمرکز بر تبدیل که خرید نقدی و اقساطی خدمات سفر را پوشش دهد.",
    )
    replace_paragraph(
        paragraphs[44],
        "ادغام عملکرد امن درگاه پرداخت آنلاین برای پرداخت نقدی و پرداخت پیش پرداخت در سفارش های اقساطی.",
    )
    replace_paragraph(
        paragraphs[47],
        "ارائه پنل ادمین برای مدیریت محتوا، پکیج ها، رزروها، مشتریان، پرداخت ها، درخواست های اقساطی، بررسی چک و تجزیه و تحلیل داده ها.",
    )
    replace_paragraph(
        paragraphs[59],
        "کاربران بتوانند محصولات مسافرتی را از طریق وب سایت جستجو، مشاهده و درخواست یا خریداری کنند و در صورت واجد شرایط بودن، روش پرداخت نقدی یا خرید اقساطی را انتخاب نمایند.",
    )
    replace_paragraph(
        paragraphs[63],
        "درگاه پرداخت برای پرداخت نقدی و پرداخت پیش پرداخت به طور امن و قابل اعتماد کار کند و ثبت وضعیت پرداخت تکراری نباشد.",
    )
    replace_paragraph(
        paragraphs[64],
        "اطلاعات رزرو، پرداخت نقدی، درخواست اقساط و تصمیم بررسی با CRM شرکت همگام سازی شود.",
    )
    replace_paragraph(
        paragraphs[65],
        "مشتریان اعلان های خودکار ایمیل یا پیامک برای اقدامات کلیدی، وضعیت چک، پرداخت پیش پرداخت و سررسیدهای اقساط دریافت کنند.",
    )
    replace_paragraph(
        paragraphs[68],
        "ذینفعان کسب و کار بتوانند رفتار بازدیدکنندگان، عملکرد رزرو، درآمد، نرخ تبدیل و عملکرد خریدهای اقساطی را ردیابی کنند.",
    )

    replace_paragraph(paragraphs[492], "۹.۱۴ درگاه پرداخت و خرید اقساطی")
    replace_paragraph(
        paragraphs[493],
        "وب سایت باید از پرداخت آنلاین امن برای خرید نقدی و پیش پرداخت سفارش های اقساطی پشتیبانی کند. پول مستقیما به حساب آژانس واریز می شود و هیچ گونه اتصال مالی مستقیمی بین کاربر و هتل یا ایرلاین در سایت وجود نخواهد داشت. منطق کامل خرید اقساطی، بررسی چک و مجوز صدور در بخش ۱۸ این سند تعریف شده است.",
    )
    replace_paragraph(paragraphs[498], "نیازمندی های پرداخت نقدی و پیش پرداخت:")
    replace_paragraph(paragraphs[505], "تاریخچه پرداخت ها، پیش پرداخت و برنامه اقساط در پنل مشتری.")
    replace_paragraph(paragraphs[507], "همگام سازی CRM پس از پرداخت نقدی، ثبت درخواست اقساط یا تغییر وضعیت آن.")
    replace_paragraph(paragraphs[1034], "درگاه پرداخت نقدی و خرید اقساطی با بررسی چک.")
    replace_paragraph(paragraphs[1072], "درگاه پرداخت نقدی و درخواست خرید اقساطی با بررسی دستی چک.")


def append_installment_section(doc):
    make_paragraph(doc, "۱۸. الزامات ویژه خرید اقساطی قسطی روو", "major")
    body(
        doc,
        "این بخش الزامات قطعی ماژول خرید اقساطی را تعریف می کند. تمام قابلیت های پایه سند، از جمله کاتالوگ سفر، جستجو، رزرو، پرداخت نقدی، APIهای تامین کننده، CRM، پنل مشتری، پنل ادمین، پشتیبانی، تست و استقرار، پابرجا هستند. این ماژول فقط مسیر پرداخت را برای سفارش های واجد شرایط گسترش می دهد و نباید تجربه خرید نقدی را مختل کند.",
    )

    make_paragraph(doc, "۱۸.۱ هدف و دامنه", "sub")
    body(
        doc,
        "کاربر پس از انتخاب محصول و پیش از نهایی کردن سفارش، تعداد ماه های بازپرداخت و شیوه پیش پرداخت را مشخص می کند. سامانه هزینه اقساط را شفاف نمایش می دهد، چک یا مدارک لازم را دریافت می کند و درخواست را برای بررسی دستی ارسال می نماید. فقط پس از تایید چک، کاربر به پرداخت پیش پرداخت هدایت می شود یا در خرید کاملا اقساطی به بخش چاپ یا صدور وارد می گردد.",
    )
    bullet(doc, "دامنه این نسخه شامل تور، پرواز، هتل، اتوبوس، قطار و هر دسته محصولی است که مدیر برای فروش اقساطی فعال می کند.")
    bullet(doc, "پرداخت نقدی موجود بدون تغییر باقی می ماند و برای هر سفارش واجد شرایط باید قابل انتخاب باشد.")
    bullet(doc, "منظور از بخش چاپ در این سند، صفحه یا فرایند عملیاتی صدور اسناد نهایی سفارش، مانند واچر، بلیت یا قرارداد، است. نام نهایی و اقدام عملیاتی این بخش باید پیش از طراحی نهایی توسط کسب و کار تایید شود.")
    bullet(doc, "وصول خودکار اقساط، پیگیری حقوقی چک برگشتی و اعتبارسنجی خودکار خارج از دامنه MVP هستند، مگر آنکه کسب و کار آن ها را جداگانه تصویب کند.")

    make_paragraph(doc, "۱۸.۲ نقش ها و سطح دسترسی", "sub")
    add_table(
        doc,
        ["نقش", "مسئولیت در خرید اقساطی", "محدوده دسترسی"],
        [
            ["مشتری", "انتخاب طرح، ثبت پیش پرداخت، بارگذاری چک و پیگیری وضعیت", "فقط سفارش ها و مدارک خود"],
            ["کارشناس بررسی چک", "بررسی مدارک، تایید، رد یا درخواست اصلاح", "مدارک و اطلاعات لازم برای بررسی"],
            ["کارشناس مالی", "مشاهده برنامه اقساط، پیش پرداخت و گزارش مالی", "داده مالی و وضعیت اقساط"],
            ["پشتیبانی", "پاسخ گویی بر اساس وضعیت سفارش", "بدون دسترسی غیرضروری به تصویر و اطلاعات حساس چک"],
            ["مدیر سیستم", "تنظیم سیاست ها، نقش ها، سقف ها و گزارش ها", "دسترسی مدیریتی با ثبت کامل لاگ"],
        ],
        [1.35, 3.05, 2.0],
    )

    make_paragraph(doc, "۱۸.۳ سیاست مالی و روش محاسبه", "sub")
    body(
        doc,
        "در نسخه اولیه، کارمزد به صورت خطی و غیرمرکب محاسبه می شود: برای هر ماه انتخاب شده، ۶ درصد کارمزد به مانده ای که قرار است اقساطی پرداخت شود اضافه می گردد. کارمزد به مبلغ پیش پرداخت نقدی تعلق نمی گیرد. این قاعده باید در تنظیمات و متن شرایط خرید به صورت شفاف نمایش داده شود.",
    )
    add_table(
        doc,
        ["نماد", "تعریف", "قاعده محاسبه"],
        [
            ["P", "قیمت نهایی سفارش پس از تخفیف ها و هزینه های عادی", "مبلغ مبنای سفارش"],
            ["D", "پیش پرداخت نقدی", "در حالت تمام اقساطی برابر صفر است"],
            ["A", "مانده قابل تقسیط", "قیمت نهایی پس از کسر پیش پرداخت"],
            ["n", "تعداد ماه های بازپرداخت", "یکی از گزینه های مجاز مدیر"],
            ["r", "نرخ کارمزد ماهانه", "۰٫۰۶ یا ۶ درصد برای هر ماه انتخاب شده"],
            ["F", "مجموع کارمزد اقساط", "مانده قابل تقسیط ضربدر نرخ ماهانه ضربدر تعداد ماه"],
            ["I", "مبلغ هر قسط", "جمع مانده قابل تقسیط و کارمزد، تقسیم بر تعداد ماه"],
            ["T", "کل تعهد مشتری", "پیش پرداخت به اضافه مانده قابل تقسیط و کارمزد"],
        ],
        [0.65, 2.4, 3.35],
    )
    bullet(doc, "در خرید کاملا اقساطی، D برابر صفر است. در خرید ترکیبی، D باید بزرگ تر از صفر و کوچک تر از P باشد.")
    bullet(doc, "مبلغ های مالی باید در واحد نمایش استاندارد سامانه ثبت و به کاربر نشان داده شوند. گرد کردن اقساط باید به گونه ای انجام شود که اقساط نخست یکسان باشند و اختلاف گرد کردن در قسط آخر اعمال شود.")
    bullet(doc, "قیمت نهایی، نرخ کارمزد، تعداد ماه، مبلغ پیش پرداخت، کارمزد، برنامه سررسید و مبلغ هر قسط در زمان ثبت درخواست به صورت نسخه شده ذخیره می شوند و تغییر تنظیمات آینده نباید این سابقه را تغییر دهد.")
    body(
        doc,
        "نمونه اجرایی: برای سفارش ۱۰۰ میلیون تومان با پیش پرداخت ۴۰ میلیون تومان و بازپرداخت ۳ ماهه، مانده قابل تقسیط ۶۰ میلیون تومان است. کارمزد ۱۰٫۸ میلیون تومان می شود، مجموع اقساط ۷۰٫۸ میلیون تومان است و هر قسط ۲۳٫۶ میلیون تومان خواهد بود. مجموع پرداخت مشتری ۱۱۰٫۸ میلیون تومان است.",
    )

    make_paragraph(doc, "۱۸.۴ مسیر کاربر و کنترل صدور", "sub")
    body(doc, "مسیر پرداخت نقدی به شکل فعلی ادامه دارد. مسیر اقساطی باید دقیقا به ترتیب زیر اجرا شود:")
    add_table(
        doc,
        ["گام", "اقدام کاربر یا سامانه", "نتیجه لازم"],
        [
            ["۱", "کاربر محصول و اطلاعات مسافر را انتخاب می کند", "قیمت و ظرفیت معتبر می شود"],
            ["۲", "کاربر در تسویه حساب، پرداخت اقساطی را انتخاب می کند", "تنها در صورت واجد شرایط بودن سفارش"],
            ["۳", "کاربر تعداد ماه و نوع پیش پرداخت را مشخص می کند", "نمایش آنی مبلغ هر قسط، کارمزد و کل تعهد"],
            ["۴", "کاربر شرایط اقساط را می پذیرد و چک یا مدارک لازم را بارگذاری می کند", "درخواست وارد صف بررسی می شود"],
            ["۵", "کارشناس مدارک را تایید، رد یا برای اصلاح بازمی گرداند", "تصمیم همراه با زمان و علت ثبت می شود"],
            ["۶ الف", "اگر پیش پرداخت بیشتر از صفر باشد", "کاربر فقط پس از تایید چک به پرداخت پیش پرداخت هدایت می شود"],
            ["۶ ب", "اگر پیش پرداخت صفر باشد", "کاربر فقط پس از تایید چک مستقیما به بخش چاپ یا صدور می رود"],
            ["۷", "سامانه شروط پرداخت و بررسی را کنترل می کند", "صدور یا چاپ پیش از عبور از شروط مجاز نیست"],
        ],
        [0.55, 3.55, 2.3],
    )

    make_paragraph(doc, "۱۸.۵ چرخه وضعیت درخواست", "sub")
    add_table(
        doc,
        ["وضعیت", "معنا", "گذار مجاز بعدی"],
        [
            ["پیش نویس", "طرح اقساط ساخته شده اما ارسال نشده است", "در انتظار بارگذاری چک یا لغو"],
            ["در انتظار بارگذاری چک", "مدرک موردنیاز کامل نیست", "در انتظار بررسی یا لغو"],
            ["در انتظار بررسی", "مدارک برای تصمیم کارشناس ارسال شده است", "تایید، رد یا نیازمند اصلاح"],
            ["نیازمند اصلاح مدارک", "کاربر باید مدرک جدید یا کامل بارگذاری کند", "در انتظار بررسی یا انقضا"],
            ["تایید شده", "چک و شرایط درخواست تایید شده است", "پرداخت پیش پرداخت یا آماده چاپ یا صدور"],
            ["در انتظار پرداخت پیش پرداخت", "سفارش ترکیبی منتظر تراکنش موفق است", "پیش پرداخت پرداخت شد، ناموفق یا منقضی"],
            ["آماده چاپ یا صدور", "همه شروط لازم برای اقدام عملیاتی برقرار است", "چاپ یا صدور انجام شد"],
            ["اقساط فعال", "سفارش صادر شده و برنامه سررسید در حال پیگیری است", "تسویه، لغو یا نکول"],
            ["رد شده یا لغو شده یا منقضی", "درخواست دیگر قابل ادامه خودکار نیست", "شروع درخواست جدید در صورت مجاز بودن"],
        ],
        [1.55, 2.8, 2.05],
    )
    body(doc, "هر تغییر وضعیت باید اتمی، قابل حسابرسی و فقط از مسیر مجاز انجام شود. وب هوک تکراری درگاه یا ارسال دوباره فرم نباید باعث ایجاد تراکنش، صدور یا برنامه اقساطی تکراری شود.")

    make_paragraph(doc, "۱۸.۶ نیازمندی های عملکردی", "sub")
    requirements = [
        ("FR I 01", "احراز واجد شرایط بودن", "سامانه قبل از نمایش اقساط، فعال بودن طرح برای نوع محصول، مبلغ سفارش، تامین کننده، تعداد ماه مجاز و سیاست های جاری را در سمت سرور کنترل می کند."),
        ("FR I 02", "انتخاب طرح", "کاربر بتواند تعداد ماه را از فهرست تنظیم پذیر انتخاب کند و یکی از دو شیوه تمام اقساطی یا پیش پرداخت به اضافه اقساط را برگزیند."),
        ("FR I 03", "ماشین حساب اقساط", "با هر تغییر تعداد ماه یا پیش پرداخت، قیمت نهایی، مانده قابل تقسیط، کارمزد، مبلغ هر قسط و کل تعهد فوری و به صورت سمت سرور محاسبه و نمایش داده شود."),
        ("FR I 04", "پذیرش شرایط", "ثبت درخواست فقط پس از نمایش خلاصه مالی و پذیرش متن شرایط خرید اقساطی و تعهدات مربوط به چک ممکن است."),
        ("FR I 05", "بارگذاری چک", "بارگذاری JPG، PNG و PDF با سقف حجم و تعداد فایل قابل تنظیم پشتیبانی شود. هر فایل باید به سفارش، کاربر، زمان و وضعیت بررسی متصل باشد."),
        ("FR I 06", "بررسی مدارک", "کارشناس مجاز بتواند درخواست را تایید، رد یا نیازمند اصلاح اعلام کند. برای رد یا اصلاح، علت قابل نمایش به کاربر الزامی است و یادداشت داخلی نباید به مشتری نشان داده شود."),
        ("FR I 07", "پرداخت پیش پرداخت", "برای درخواست تاییدشده با پیش پرداخت بیشتر از صفر، یک تراکنش معتبر درگاه ایجاد شود. برگشت از درگاه، ناموفق بودن و وب هوک تکراری باید بدون ثبت دوباره مدیریت شوند."),
        ("FR I 08", "کنترل چاپ و صدور", "موتور چاپ یا صدور باید پیش از انجام اقدام، تایید چک و در حالت ترکیبی، پرداخت موفق پیش پرداخت را کنترل کند. صرف ایجاد درخواست یا بارگذاری چک مجوز صدور نیست."),
        ("FR I 09", "برنامه اقساط", "پس از عبور از شروط صدور، برای سفارش یک برنامه شامل شماره قسط، مبلغ، سررسید و وضعیت ایجاد شود و در پنل مشتری قابل مشاهده باشد."),
        ("FR I 10", "پنل مشتری", "کاربر بتواند وضعیت درخواست، دلیل رد یا اصلاح، رسید پیش پرداخت، اسناد صادرشده، برنامه اقساط و اعلان های مرتبط را ببیند؛ اما نتواند پس از تایید، مبلغ یا مدت را تغییر دهد."),
        ("FR I 11", "پنل ادمین", "مدیر بتواند نرخ کارمزد، گزینه های ماه، حداقل و حداکثر مبلغ، حداقل پیش پرداخت، دسته های مجاز، سیاست مدارک، مهلت بررسی و متن شرایط را بدون تغییر سابقه درخواست های ثبت شده تنظیم کند."),
        ("FR I 12", "اعلان و CRM", "ثبت درخواست، بارگذاری چک، نیاز به اصلاح، تایید یا رد، پرداخت پیش پرداخت، آماده شدن برای چاپ یا صدور و سررسید قسط باید رویداد اعلان و همگام سازی CRM ایجاد کند."),
        ("FR I 13", "گزارش و حسابرسی", "همه اقدام های حساس، از جمله مشاهده مدرک، تصمیم کارشناس، تغییر تنظیمات، پرداخت و صدور، همراه با کاربر، زمان، شناسه درخواست و نتیجه در لاگ حسابرسی ثبت شوند."),
        ("FR I 14", "لغو و انقضا", "سامانه باید مهلت پرداخت پیش پرداخت و مهلت تکمیل مدارک را کنترل کند. سیاست لغو، استرداد و اثر آن بر برنامه اقساط باید توسط کسب و کار تنظیم و پیاده سازی شود."),
    ]
    add_table(doc, ["شناسه", "عنوان", "نیازمندی"], requirements, [0.85, 1.55, 4.0])

    make_paragraph(doc, "۱۸.۷ داده های اصلی و یکپارچه سازی", "sub")
    add_table(
        doc,
        ["موجودیت", "فیلدهای کلیدی", "کاربرد"],
        [
            ["Installment Plan", "سفارش، مشتری، قیمت نهایی، پیش پرداخت، تعداد ماه، نرخ، کارمزد، جمع تعهد، وضعیت", "نگهداری اسنپ شات مالی و برنامه اقساط"],
            ["Installment", "شماره قسط، مبلغ، سررسید، وضعیت و رسید", "پیگیری هر سررسید"],
            ["Cheque Document", "فایل، نوع، زمان بارگذاری، وضعیت بررسی، دلیل رد و دسترسی", "مدیریت محرمانه مدارک"],
            ["Review Case", "بررسی کننده، تصمیم، زمان، علت قابل نمایش و یادداشت داخلی", "گردش بررسی و حسابرسی"],
            ["Down Payment", "مبلغ، شناسه درگاه، وضعیت، زمان و وب هوک", "کنترل پیش پرداخت سفارش ترکیبی"],
            ["Audit Event", "کاربر، نقش، اقدام، زمان، شناسه درخواست و نتیجه", "ردیابی اقدامات حساس"],
        ],
        [1.45, 3.45, 1.5],
    )
    body(doc, "APIهای لازم شامل دریافت گزینه های اقساط و پیش نمایش محاسبه، ایجاد یا به روزرسانی پیش نویس، بارگذاری و فهرست مدارک، ارسال درخواست برای بررسی، مشاهده وضعیت مشتری، فهرست بررسی ادمین، تایید یا رد یا درخواست اصلاح، ایجاد پرداخت پیش پرداخت، دریافت وب هوک درگاه و دریافت مجوز چاپ یا صدور هستند.")
    body(doc, "CRM باید علاوه بر رویدادهای پایه، رویدادهای ثبت درخواست اقساط، تغییر وضعیت چک، تصمیم بررسی، پرداخت پیش پرداخت، صدور، سررسید، پرداخت قسط و تاخیر را در صورت وجود فرایند وصول دریافت کند.")

    make_paragraph(doc, "۱۸.۸ امنیت، حریم خصوصی و قابلیت اطمینان", "sub")
    bullet(doc, "تصاویر و PDFهای چک در انتقال و ذخیره سازی محافظت شوند و فقط با کنترل دسترسی نقش محور و پیوند محدود زمانی در اختیار نقش های مجاز قرار گیرند.")
    bullet(doc, "اطلاعات حساس چک نباید در لاگ های عمومی، پیامک، ایمیل، CRM غیرمجاز یا صفحه پشتیبانی عمومی نمایش داده شود.")
    bullet(doc, "تمام محاسبات مالی و گذارهای وضعیت در سمت سرور اعتبارسنجی شوند؛ داده ارسالی مرورگر مبنای اعتماد نیست.")
    bullet(doc, "فرایند پرداخت، بررسی و صدور باید دارای شناسه یکتا و کنترل هم زمانی باشد تا درخواست یا تراکنش تکراری به صدور دوباره منجر نشود.")
    bullet(doc, "سیاست نگهداری، حذف، دسترسی و بازیابی مدارک چک باید با الزامات حقوقی و سیاست حریم خصوصی مصوب کسب و کار هم خوان باشد.")

    make_paragraph(doc, "۱۸.۹ معیارهای پذیرش و تست", "sub")
    add_table(
        doc,
        ["سناریو", "نتیجه مورد انتظار"],
        [
            ["تغییر ماه یا پیش پرداخت", "سامانه مبلغ هر قسط، کارمزد و کل تعهد را بی درنگ و با قاعده نسخه شده به روز می کند."],
            ["خرید ترکیبی تاییدشده", "کاربر پیش از تایید چک به درگاه نمی رود و پس از تایید فقط با پرداخت موفق پیش پرداخت به چاپ یا صدور می رسد."],
            ["خرید تمام اقساطی تاییدشده", "کاربر پس از تایید چک بدون پرداخت آنلاین پیش پرداخت، به بخش چاپ یا صدور می رود."],
            ["رد یا اصلاح چک", "صدور مسدود است، دلیل قابل فهم نمایش داده می شود و کاربر در صورت مجاز بودن می تواند مدرک جدید ثبت کند."],
            ["پرداخت یا وب هوک تکراری", "فقط یک پرداخت و یک مجوز صدور ثبت می شود."],
            ["تغییر تنظیمات مدیر", "درخواست های قبلی مبلغ، نرخ، برنامه یا شرایط مالی خود را از دست نمی دهند."],
            ["دسترسی نقش ها", "کاربر و نقش غیرمجاز به چک یا یادداشت داخلی دسترسی ندارند."],
            ["انقضا یا لغو", "سامانه وضعیت سفارش، رزرو موجودی و مسیر بازگشت یا استرداد را طبق سیاست مصوب به روز می کند."],
        ],
        [2.2, 4.2],
    )

    make_paragraph(doc, "۱۸.۱۰ معیارهای محصول و برنامه انتشار", "sub")
    add_table(
        doc,
        ["معیار", "کاربرد"],
        [
            ["نرخ انتخاب اقساط", "درصد سفارش های واجد شرایط که پرداخت اقساطی را انتخاب می کنند"],
            ["نرخ تکمیل درخواست", "درصد درخواست هایی که مدارک کامل و ارسال شده دارند"],
            ["نرخ تایید چک", "کیفیت ورودی و سیاست اعتبار سنجی"],
            ["میانگین زمان بررسی", "کارایی عملیات بررسی دستی"],
            ["نرخ موفقیت پیش پرداخت", "کیفیت مسیر درگاه پس از تایید"],
            ["ارزش سفارش های اقساطی", "اثر اقتصادی ماژول"],
            ["تماس های پشتیبانی اقساط", "شفافیت تجربه و پیام ها"],
        ],
        [2.25, 4.15],
    )
    body(doc, "انتشار پیشنهادی در سه مرحله است: ابتدا نهایی سازی سیاست مالی، متن شرایط، نوع چک و تعریف بخش چاپ یا صدور؛ سپس MVP برای دسته های محدود با بررسی دستی، تعداد ماه محدود و گزارش عملیاتی؛ و در مرحله بعد اعلان سررسید، گزارش مالی کامل، قوانین متنوع بر اساس محصول و در صورت تصویب، یکپارچه سازی اعتبارسنجی یا وصول." )

    make_paragraph(doc, "۱۸.۱۱ تصمیم های باز پیش از توسعه", "sub")
    bullet(doc, "تایید نهایی اینکه کارمزد ۶ درصد برای هر ماه انتخاب شده است یا فقط ماه های پس از ماه اول. این سند برای MVP، قاعده اول را مبنا قرار داده است.")
    bullet(doc, "تعیین تعداد ماه های مجاز، حداقل و حداکثر مبلغ خرید، حداقل پیش پرداخت و دسته های محصول مجاز.")
    bullet(doc, "تعیین نوع و تعداد چک ها، الزام چک صیادی یا الکترونیکی، اطلاعات لازم برای ثبت و SLA بررسی.")
    bullet(doc, "تعیین دقیق معنای بخش چاپ یا صدور و اینکه موجودی و قیمت محصول در فاصله بررسی چک تا چه زمانی رزرو می ماند.")
    bullet(doc, "تدوین سیاست لغو، استرداد، نکول، تاخیر، برگشت چک و مسئولیت عملیات وصول پیش از راه اندازی عمومی.")

    make_paragraph(doc, "۱۸.۱۲ ماتریس انطباق با قابلیت های پایه", "sub")
    add_table(
        doc,
        ["قابلیت پایه", "وضعیت در قسطی روو", "تغییر لازم"],
        [
            ["جستجو و مشاهده محصول", "حفظ", "بدون تغییر دامنه اصلی"],
            ["رزرو و استعلام", "تطبیق", "تشخیص واجد شرایط بودن اقساط در تسویه حساب"],
            ["پرداخت نقدی", "حفظ", "مسیر فعلی بدون افت تجربه"],
            ["درگاه پرداخت", "تطبیق", "پشتیبانی از پیش پرداخت پس از تایید چک"],
            ["پنل مشتری", "تطبیق", "نمایش درخواست، مدارک، برنامه و سررسید اقساط"],
            ["پنل ادمین", "تطبیق", "تنظیم سیاست و بررسی چک و درخواست"],
            ["CRM و اعلان ها", "تطبیق", "رویدادهای اقساط، چک و پرداخت افزوده می شود"],
            ["چاپ یا صدور اسناد", "تطبیق", "گیت مجوز بر اساس تایید چک و پیش پرداخت"],
        ],
        [1.9, 1.3, 3.2],
    )


def assert_reference_hash():
    import hashlib

    actual = hashlib.sha256(REFERENCE_DOCX.read_bytes()).hexdigest().upper()
    if actual != REFERENCE_HASH:
        raise RuntimeError("The retained reference snapshot changed; fresh distillation is required.")


def main():
    assert_reference_hash()
    doc = Document(REFERENCE_DOCX)
    update_reference_content(doc)
    append_installment_section(doc)
    doc.core_properties.title = "سند نیازمندی های محصول قسطی روو"
    doc.core_properties.subject = "پلتفرم رزرو و خرید اقساطی خدمات سفر"
    doc.core_properties.comments = ""
    doc.save(FINAL_DOCX)
    print("Created DOCX successfully")


if __name__ == "__main__":
    main()
