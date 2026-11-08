import io
import re
import zipfile
from datetime import date, datetime
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter
from fastapi import HTTPException
from .finance import fail

def formatted_currency(number_format):
    # Locale-only tokens such as [$-409] do not denote a dollar currency.
    fmt = re.sub(r"\[\$-[^\]]*\]", "", str(number_format or "").upper())
    tags = re.findall(r"\[\$([^\]-]+)(?:-[^\]]*)?\]", fmt)
    if any(tag not in {"USD","EUR","TRY","IRT","$","€","₺"} for tag in tags):
        fail("ارز قالب سلول پشتیبانی نمی‌شود؛ مبلغ را با تومان، دلار، یورو یا لیر صریح بنویسید.")
    fmt = re.sub(r"\[\$([^\]-]+)(?:-[^\]]*)?\]", lambda match:match.group(1), fmt)
    codes = set()
    for code, symbols in {"USD": ("USD", "$"), "EUR": ("EUR", "€"), "TRY": ("TRY", "₺"), "IRT": ("IRT", "تومان")}.items():
        if code in fmt or any(symbol in fmt for symbol in symbols if symbol != code): codes.add(code)
    if len(codes)>1: fail("قالب پولی سلول چند ارز دارد؛ ارز را در مقدار سلول صریح بنویسید.")
    return next(iter(codes), "")


async def read_sheets(upload, *, locations=False, ignored_columns=(), money_columns=(), table_columns=()):
    if not getattr(upload,"filename","").lower().endswith(".xlsx"): fail("فایل XLSX معتبر انتخاب کنید.")
    raw=await upload.read(5*1024*1024+1)
    if len(raw)>5*1024*1024: fail("حداکثر حجم فایل ۵ مگابایت است.")
    book=None
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            if sum(i.file_size for i in archive.infolist())>30*1024*1024: fail("حجم بازشده فایل بیش از حد مجاز است.")
        book=load_workbook(io.BytesIO(raw),read_only=True,data_only=False)
        sheets={}
        for sheet in book:
            if sheet.title in {"Guide", "راهنما"}: continue
            iterator=sheet.iter_rows(); header=next(iterator,[])
            keys=[str(c.value or "").strip() for c in header]
            if table_columns:
                # Excel can retain formatting or pasted notes far beyond the rate table.
                # Only trailing unlabelled columns are outside the table; never shift
                # internal blanks, duplicate headers or unknown named columns.
                while keys and not keys[-1]: keys.pop()
            if len(keys)>80 or len(keys)!=len(set(keys)) or any(not k or k.startswith("__excel_") for k in keys):
                fail(f"شیت «{sheet.title}»، ردیف ۱: نام ستون‌ها خالی یا تکراری نباشد؛ حداکثر ۸۰ ستون مجاز است.")
            if table_columns and set(keys)-set(table_columns):
                unknown=[f"«{key}» (سلول {get_column_letter(index)}1)" for index,key in enumerate(keys,1) if key not in table_columns]
                fail(f"شیت «{sheet.title}»، ردیف ۱ — ستون‌های ناشناخته: "+"، ".join(unknown)+"\nنام‌های مجاز ستون‌ها: "+"، ".join(table_columns))
            rows=[]
            outside_count=0
            outside_examples=[]
            for index,cells in enumerate(iterator,2):
                if index>1001: fail("هر شیت حداکثر ۱۰۰۰ ردیف داشته باشد.")
                if table_columns:
                    for cell in cells[len(keys):]:
                        if cell.value is not None:
                            outside_count+=1
                            if len(outside_examples)<3: outside_examples.append(cell.coordinate)
                cells=[(n,c) for n,c in enumerate(cells) if n<len(keys) and keys[n] not in ignored_columns]
                if not any(c.value is not None for _,c in cells): continue
                errors=[]
                for _,cell in cells:
                    if cell.data_type in {"f", "e"}:
                        errors.append(f"شیت «{sheet.title}»، سلول {cell.coordinate} (ستون {keys[cell.column-1]}): فرمول یا خطای Excel مجاز نیست؛ مقدار نهایی را وارد کنید.")
                if errors and not locations: fail(f"ردیف {index}: "+" ".join(errors))
                def value(cell, key):
                    if isinstance(cell.value,datetime): return cell.value.date().isoformat()
                    if isinstance(cell.value,date): return cell.value.isoformat()
                    if key in money_columns and cell.data_type == "n" and isinstance(cell.value,(int,float)) and not isinstance(cell.value,bool):
                        try: currency=formatted_currency(cell.number_format)
                        except HTTPException as exc: fail(f"شیت «{sheet.title}»، سلول {cell.coordinate} (ستون {key}): "+str(exc.detail))
                        if currency: return str(cell.value)+" "+currency
                    return str(cell.value) if cell.value is not None else ""
                row={keys[n]:value(c,keys[n]) for n,c in cells}
                if locations: row.update(__excel_row=index, __excel_errors=errors)
                rows.append(row)
            if table_columns and outside_count and rows:
                rows[0]["__excel_warnings"]=[
                    f"{outside_count} سلول دارای محتوا بیرون از جدولِ {len(keys)} ستونی (مانند {'، '.join(outside_examples)}) در قیمت‌ها وارد نمی‌شود؛ جدول قیمت را پیش از ثبت نهایی بررسی کنید."
                ]
            sheets[sheet.title]=rows
        return sheets
    except HTTPException: raise
    except Exception: fail("فایل Excel قابل خواندن نیست.")
    finally:
        if book: book.close()
