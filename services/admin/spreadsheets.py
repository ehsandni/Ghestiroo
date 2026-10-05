import io
import zipfile
from datetime import date, datetime
from openpyxl import load_workbook
from fastapi import HTTPException
from .finance import fail

async def read_sheets(upload):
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
            if sheet.title=="Guide": continue
            iterator=sheet.iter_rows(); header=next(iterator,[])
            keys=[str(c.value or "").strip() for c in header]
            if len(keys)>80 or len(keys)!=len(set(keys)) or any(not k for k in keys): fail("نام ستون‌ها خالی یا تکراری نباشد؛ حداکثر ۸۰ ستون مجاز است.")
            rows=[]
            for index,cells in enumerate(iterator,2):
                if index>1001: fail("هر شیت حداکثر ۱۰۰۰ ردیف داشته باشد.")
                if not any(c.value is not None for c in cells): continue
                if any(c.data_type=="f" for c in cells): fail(f"ردیف {index}: فرمول مجاز نیست؛ مقدار نهایی را قرار دهید.")
                def value(cell):
                    if isinstance(cell.value,datetime): return cell.value.date().isoformat()
                    if isinstance(cell.value,date): return cell.value.isoformat()
                    return str(cell.value) if cell.value is not None else ""
                rows.append({keys[n]:value(c) for n,c in enumerate(cells) if n<len(keys)})
            sheets[sheet.title]=rows
        return sheets
    except HTTPException: raise
    except Exception: fail("فایل Excel قابل خواندن نیست.")
    finally:
        if book: book.close()
