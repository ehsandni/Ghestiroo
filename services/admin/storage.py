import io
import warnings
from pathlib import Path
from uuid import uuid4
from PIL import Image
from fastapi import HTTPException
from .db import DATA
from .models import ManagedFile

UPLOADS=DATA / "uploads"
UPLOADS.mkdir(parents=True,exist_ok=True)
LIMIT=8*1024*1024

async def save_upload(db, upload, private=True, case_id=None):
    if not upload or not getattr(upload,"filename",""): return None
    return save_file(db, upload.filename, await upload.read(LIMIT+1), private, case_id)


def save_file(db, filename, raw, private=True, case_id=None, *, file_id=None):
    if len(raw)>LIMIT or not raw: raise HTTPException(400,"فایل باید بین ۱ بایت و ۸ مگابایت باشد.")
    name=Path(filename.replace("\\","/")).name[:200]
    if private and raw.startswith(b"%PDF-"):
        ext=".pdf"; mime="application/pdf"
    else:
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error",Image.DecompressionBombWarning)
                im=Image.open(io.BytesIO(raw)); im.load()
                if im.width*im.height>25_000_000: raise ValueError()
                if private:
                    formats={"JPEG":(".jpg","image/jpeg"),"PNG":(".png","image/png"),"WEBP":(".webp","image/webp")}
                    if im.format not in formats: raise ValueError()
                    ext,mime=formats[im.format]
                else:
                    im.thumbnail((2400,2400))
                    result=io.BytesIO(); im.convert("RGBA" if "A" in im.getbands() or "transparency" in im.info else "RGB").save(result,"WEBP",quality=88)
                    raw=result.getvalue(); ext=".webp"; mime="image/webp"
        except Exception:
            raise HTTPException(400,"تصویر معتبر JPG، PNG یا WebP ارسال کنید؛ مدارک خصوصی می‌توانند PDF باشند.")
    filename=uuid4().hex+ext
    (UPLOADS/filename).write_bytes(raw)
    db.info.setdefault("new_uploads",[]).append(UPLOADS/filename)
    record=ManagedFile(name=name,path=filename,mime=mime,size=len(raw),private=private,case_id=case_id)
    if file_id:
        record.id = file_id
    db.add(record); db.flush()
    return record.id
