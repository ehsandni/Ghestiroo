"""Behavioral tests for the local Python worker; no external services are contacted."""

from __future__ import annotations

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from openpyxl import Workbook
from PIL import Image

from services import processor


class ProcessorTests(unittest.TestCase):
    def test_excel_summary_limits_preview_without_losing_sheet_metadata(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.xlsx"
            workbook = Workbook()
            sheet = workbook.active
            sheet.title = "Trips"
            for row in range(1, 7):
                sheet.append([f"cell-{row}-{column}" for column in range(1, 14)])
            workbook.save(path)

            result = processor.excel_summary(path)

        self.assertEqual(len(result["sheets"]), 1)
        self.assertEqual(result["sheets"][0]["title"], "Trips")
        self.assertEqual(result["sheets"][0]["maxRows"], 6)
        self.assertEqual(result["sheets"][0]["maxColumns"], 13)
        self.assertEqual(len(result["sheets"][0]["preview"]), 5)
        self.assertEqual(len(result["sheets"][0]["preview"][0]), 12)

    def test_image_is_resized_and_encoded_as_webp(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.png"
            output = Path(directory) / "optimized.webp"
            Image.new("RGB", (3000, 1000), "navy").save(source)

            result = processor.optimize_image(source, output)

            with Image.open(output) as image:
                self.assertEqual(image.format, "WEBP")
                self.assertEqual(image.size, (2400, 800))
            self.assertEqual(result["width"], 2400)
            self.assertEqual(result["height"], 800)
            self.assertGreater(result["bytes"], 0)

    def test_pdf_generation_uses_bundled_persian_font(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            payload = Path(directory) / "payload.json"
            output = Path(directory) / "report.pdf"
            payload.write_text(json.dumps({"title": "گزارش سفر", "lines": ["پرداخت اقساطی"]}), encoding="utf-8")
            font = Path(__file__).resolve().parents[2] / "public" / "fonts" / "b-nazanin.ttf"

            with patch.dict(os.environ, {"PERSIAN_FONT_PATH": str(font)}):
                processor.generate_pdf(payload, output)

            self.assertTrue(output.read_bytes().startswith(b"%PDF-"))
            self.assertGreater(output.stat().st_size, 1000)

    def test_supplier_rejects_non_http_urls_and_reads_json_without_network(self) -> None:
        with self.assertRaises(ValueError):
            processor.fetch_supplier("file:///etc/passwd")

        def respond(request: httpx.Request) -> httpx.Response:
            self.assertEqual(request.headers["accept"], "application/json")
            return httpx.Response(200, json={"tours": 2})

        real_client = httpx.Client
        transport = httpx.MockTransport(respond)
        with patch.object(processor.httpx, "Client", side_effect=lambda **kwargs: real_client(transport=transport, **kwargs)):
            result = processor.fetch_supplier("https://supplier.example.test/tours")

        self.assertEqual(result, {"status": 200, "data": {"tours": 2}})


if __name__ == "__main__":
    unittest.main()
