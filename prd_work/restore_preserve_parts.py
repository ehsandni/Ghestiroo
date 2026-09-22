from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile


WORK_DIR = Path(r"C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo\prd_work")
REFERENCE = WORK_DIR / "reference_snapshot.docx"
FINAL = Path(r"C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo\PRD_قسطی_روو.docx")

# python-docx serializes these untouched XML parts differently on save even when
# their semantic content was not edited. Restore their retained bytes so the
# final package changes only document content, the Title style, and core props.
PRESERVE = {
    "[Content_Types].xml",
    "_rels/.rels",
    "word/_rels/document.xml.rels",
    "word/numbering.xml",
    "word/settings.xml",
}


def main():
    with ZipFile(REFERENCE, "r") as reference, ZipFile(FINAL, "r") as final:
        replacement = {name: reference.read(name) for name in PRESERVE}
        entries = [(info, replacement.get(info.filename, final.read(info.filename))) for info in final.infolist()]

    with NamedTemporaryFile(suffix=".docx", delete=False, dir=FINAL.parent) as tmp:
        temp_path = Path(tmp.name)
    try:
        with ZipFile(temp_path, "w", compression=ZIP_DEFLATED) as output:
            for info, data in entries:
                output.writestr(info, data)
        temp_path.replace(FINAL)
    finally:
        if temp_path.exists():
            temp_path.unlink()
    print("Restored preserved package parts")


if __name__ == "__main__":
    main()
