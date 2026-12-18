import csv
import io
import json
from typing import Any, Dict, List
from fastapi import FastAPI, File, Form, HTTPException, UploadFile

app = FastAPI(title="MedRishi Document & OCR Extraction Service", version="0.5.0")

try:
    import pdfplumber  # type: ignore
    HAS_PDFPLUMBER = True
except Exception:
    HAS_PDFPLUMBER = False

try:
    import openpyxl  # type: ignore
    HAS_OPENPYXL = True
except Exception:
    HAS_OPENPYXL = False

try:
    from paddleocr import PaddleOCR  # type: ignore
    HAS_PADDLE = True
except Exception:
    HAS_PADDLE = False


def validate_line_math(qty: int, rate: float, disc_pct: float, gst_rate: float, line_total: float) -> bool:
    gross = qty * rate
    taxable = gross * (1.0 - disc_pct / 100.0)
    expected = round(taxable * (1.0 + gst_rate / 100.0), 2)
    return abs(expected - round(line_total, 2)) <= 1.5


def parse_csv_invoice(raw_bytes: bytes) -> Dict[str, Any]:
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    items: List[Dict[str, Any]] = []
    for row in reader:
        norm = {k.strip().lower(): (v.strip() if v else "") for k, v in row.items() if k}
        qty = int(float(norm.get("qty") or norm.get("billed_qty") or 1))
        free_qty = int(float(norm.get("free") or norm.get("free_qty") or 0))
        rate = float(norm.get("rate") or norm.get("purchase_rate") or 0)
        mrp = float(norm.get("mrp") or rate or 1)
        disc = float(norm.get("discount") or norm.get("discount_pct") or 0)
        gst = float(norm.get("gst") or norm.get("gst_rate") or 12)
        total = float(norm.get("total") or norm.get("line_total") or round(qty * rate * (1 - disc / 100) * (1 + gst / 100), 2))
        items.append({
            "rawMedicineName": norm.get("medicine") or norm.get("item") or norm.get("product") or "Unknown Item",
            "batchNumber": (norm.get("batch") or norm.get("batch_no") or "PENDING").upper(),
            "expiryDate": norm.get("expiry") or norm.get("expiry_date") or "2028-12-31",
            "billedQtyUnits": max(1, qty),
            "freeQtyUnits": max(0, free_qty),
            "purchaseRatePerUnit": rate,
            "mrpPerUnit": mrp,
            "discountPct": disc,
            "gstRate": gst,
            "lineTotal": total,
            "confidence": 0.98 if norm.get("medicine") or norm.get("item") else 0.70,
            "mathValid": validate_line_math(qty, rate, disc, gst, total),
        })
    return {
        "ocrEngine": "csv-structured-parser",
        "overallConfidence": 0.96 if items else 0.5,
        "items": items,
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "capabilities": {
            "csv": True,
            "xlsx": HAS_OPENPYXL,
            "pdfText": HAS_PDFPLUMBER,
            "paddleOcr": HAS_PADDLE,
        },
    }


@app.post("/ocr/extract")
async def extract_document(
    file: UploadFile = File(...),
    document_type: str = Form("PURCHASE_INVOICE"),
):
    raw = await file.read()
    filename = (file.filename or "").lower()

    if filename.endswith(".csv") or file.content_type == "text/csv":
        return parse_csv_invoice(raw)

    if filename.endswith(".xlsx") and HAS_OPENPYXL:
        wb = openpyxl.load_workbook(io.BytesIO(raw), data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True))
        if not rows or len(rows) < 2:
            return {"ocrEngine": "openpyxl", "overallConfidence": 0.5, "items": []}
        headers = [str(h or "").strip().lower() for h in rows[0]]
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(headers)
        for r in rows[1:]:
            writer.writerow(["" if v is None else str(v) for v in r])
        parsed = parse_csv_invoice(buf.getvalue().encode("utf-8"))
        parsed["ocrEngine"] = "openpyxl"
        return parsed

    if filename.endswith(".pdf") and HAS_PDFPLUMBER:
        with pdfplumber.open(io.BytesIO(raw)) as pdf:
            text = "\n".join(page.extract_text() or "" for page in pdf.pages)
        return {
            "ocrEngine": "pdfplumber",
            "overallConfidence": 0.80 if text.strip() else 0.20,
            "rawText": text,
            "items": [],
        }

    if HAS_PADDLE:
        ocr = PaddleOCR(use_angle_cls=True, lang="en")
        result = ocr.ocr(raw)
        lines = [line[1][0] for block in (result or []) for line in (block or [])]
        return {
            "ocrEngine": "paddleocr",
            "overallConfidence": 0.78 if lines else 0.15,
            "rawText": "\n".join(lines),
            "items": [],
        }

    raise HTTPException(
        status_code=503,
        detail={
            "code": "OCR_ENGINE_NOT_INSTALLED",
            "message": "Binary image/PDF OCR requires PaddleOCR/pdfplumber installed in ocr-service.",
        },
    )
