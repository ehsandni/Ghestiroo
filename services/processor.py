"""Trusted local worker for Ghestiroo document, image, and HTTP tasks.

It intentionally accepts only explicit subcommands. It never interprets user input
as shell code, and its structured output is written to stdout for Next.js routes.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

import arabic_reshaper
import httpx
import sentry_sdk
import structlog
from bidi.algorithm import get_display
from openpyxl import load_workbook
from PIL import Image, ImageOps
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


def configure_observability() -> structlog.stdlib.BoundLogger:
    if dsn := os.getenv("SENTRY_DSN"):
        sentry_sdk.init(dsn=dsn, environment=os.getenv("SENTRY_ENVIRONMENT", "development"))
    structlog.configure(
        processors=[
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            structlog.processors.JSONRenderer(),
        ],
        logger_factory=structlog.PrintLoggerFactory(file=sys.stderr),
    )
    return structlog.get_logger("ghestiroo.processor")


log = configure_observability()


def emit(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, ensure_ascii=False))


def persian_text(value: str) -> str:
    return get_display(arabic_reshaper.reshape(value))


def find_persian_font() -> Path:
    candidates = [
        os.getenv("PERSIAN_FONT_PATH", ""),
        "C:/Windows/Fonts/tahoma.ttf",
        "C:/Windows/Fonts/arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return Path(candidate)
    raise RuntimeError("Persian font not found. Set PERSIAN_FONT_PATH to a TTF font with Persian glyphs.")


def excel_summary(input_path: Path) -> dict[str, Any]:
    workbook = load_workbook(input_path, read_only=True, data_only=True)
    sheets: list[dict[str, Any]] = []
    for worksheet in workbook.worksheets:
        rows = []
        for row in worksheet.iter_rows(max_row=5, values_only=True):
            rows.append(["" if value is None else str(value) for value in row[:12]])
        sheets.append(
            {
                "title": worksheet.title,
                "maxRows": worksheet.max_row,
                "maxColumns": worksheet.max_column,
                "preview": rows,
            }
        )
    workbook.close()
    log.info("excel_processed", sheets=len(sheets), file_size=input_path.stat().st_size)
    return {"sheets": sheets}


def generate_pdf(payload_path: Path, output_path: Path) -> None:
    payload = json.loads(payload_path.read_text(encoding="utf-8"))
    title = str(payload.get("title", "گزارش قسطی روو"))[:160]
    lines = [str(line)[:300] for line in payload.get("lines", [])][:60]

    font_path = find_persian_font()
    font_name = "GhestirooPersian"
    pdfmetrics.registerFont(TTFont(font_name, str(font_path)))
    pdf = canvas.Canvas(str(output_path), pagesize=A4, pageCompression=1)
    page_width, page_height = A4
    y = page_height - 58

    def write_line(value: str, size: int, gap: int) -> None:
        nonlocal y
        if y < 60:
            pdf.showPage()
            pdf.setFont(font_name, size)
            y = page_height - 58
        pdf.setFont(font_name, size)
        pdf.drawRightString(page_width - 48, y, persian_text(value))
        y -= gap

    write_line(title, 18, 34)
    for line in lines:
        write_line(line, 11, 23)
    pdf.save()
    log.info("pdf_generated", pages="one_or_more", output_size=output_path.stat().st_size)


def optimize_image(input_path: Path, output_path: Path) -> dict[str, Any]:
    with Image.open(input_path) as source:
        image = ImageOps.exif_transpose(source).convert("RGB")
        image.thumbnail((2400, 2400), Image.Resampling.LANCZOS)
        image.save(output_path, "WEBP", quality=82, method=6)
        result = {"width": image.width, "height": image.height, "bytes": output_path.stat().st_size}
    log.info("image_optimized", **result)
    return result


def fetch_supplier(url: str) -> dict[str, Any]:
    if not url.startswith(("https://", "http://")):
        raise ValueError("Supplier URL must use HTTP or HTTPS.")
    with httpx.Client(timeout=httpx.Timeout(8.0, connect=3.0), follow_redirects=False) as client:
        response = client.get(url, headers={"Accept": "application/json"})
        response.raise_for_status()
        content_type = response.headers.get("content-type", "")
        body: Any = response.json() if "application/json" in content_type else response.text[:1000]
    log.info("supplier_response", status=response.status_code, host=httpx.URL(url).host)
    return {"status": response.status_code, "data": body}


def main() -> None:
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("excel-summary").add_argument("input")
    pdf_parser = commands.add_parser("generate-pdf")
    pdf_parser.add_argument("payload")
    pdf_parser.add_argument("output")
    image_parser = commands.add_parser("optimize-image")
    image_parser.add_argument("input")
    image_parser.add_argument("output")
    commands.add_parser("fetch-supplier").add_argument("url")
    args = parser.parse_args()

    if args.command == "excel-summary":
        emit(excel_summary(Path(args.input)))
    elif args.command == "generate-pdf":
        generate_pdf(Path(args.payload), Path(args.output))
        emit({"ok": True})
    elif args.command == "optimize-image":
        emit(optimize_image(Path(args.input), Path(args.output)))
    elif args.command == "fetch-supplier":
        emit(fetch_supplier(args.url))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # noqa: BLE001 - worker must turn failures into a clean non-zero result.
        log.exception("processor_failed", error=str(error))
        sentry_sdk.capture_exception(error)
        print(str(error), file=sys.stderr)
        raise SystemExit(1)
