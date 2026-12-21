import csv
import hmac
import io
import os
import tempfile
from typing import Any, Dict, List, Optional
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile

app = FastAPI(title="MedRishi Document & OCR Extraction Service", version="0.9.5")

MAX_UPLOAD_BYTES = int(os.environ.get("OCR_MAX_UPLOAD_BYTES", str(10 * 1024 * 1024)))
OCR_SERVICE_TOKEN = os.environ.get("OCR_SERVICE_TOKEN", "").strip()

ALLOWED_MIME_SIGNATURES = {
    ".pdf": (b"%PDF-",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
    ".xlsx": (b"PK\x03\x04",),
}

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


def verify_internal_auth(authorization: Optional[str] = Header(default=None)) -> None:
    """Enforces internal Bearer token authentication when OCR_SERVICE_TOKEN is set."""
    if not OCR_SERVICE_TOKEN:
        return
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail={"code": "OCR_UNAUTHORIZED", "message": "Internal bearer token required."},
        )
    token = authorization[7:].strip()
    if not hmac.compare_digest(token, OCR_SERVICE_TOKEN):
        raise HTTPException(
            status_code=401,
            detail={"code": "OCR_UNAUTHORIZED", "message": "Invalid internal bearer token."},
        )


def validate_file_signature(filename: str, raw: bytes) -> None:
    lower = filename.lower()
    for ext, sigs in ALLOWED_MIME_SIGNATURES.items():
        if lower.endswith(ext):
            if not any(raw.startswith(sig) for sig in sigs):
                raise HTTPException(
                    status_code=400,
                    detail={
                        "code": "INVALID_FILE_SIGNATURE",
                        "message": f"File content does not match expected magic bytes for {ext}.",
                    },
                )
            return


import re


def parse_unstructured_invoice_text(raw_text: str) -> Dict[str, Any]:
    """Conservative line-item extraction from PDF text or PaddleOCR lines.
    Never invents missing batch numbers, expiry dates, or MRP."""
    items: List[Dict[str, Any]] = []
    warnings: List[str] = [
        "Extracted from unstructured text — human verification is mandatory before GRN posting."
    ]
    # Matches patterns like: "Dolo 650   B102   2027-08-31   10   24.50   30.00"
    line_re = re.compile(
        r"^(?P<name>[A-Za-z][A-Za-z0-9\s\-\./]{2,48}?)\s+"
        r"(?P<batch>[A-Z0-9\-]{3,20})\s+"
        r"(?P<expiry>\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\d{4}|\d{2}/\d{4})\s+"
        r"(?P<qty>\d{1,5})\s+"
        r"(?P<rate>\d+(?:\.\d{1,2})?)(?:\s+(?P<mrp>\d+(?:\.\d{1,2})?))?$"
    )
    for raw_line in raw_text.splitlines():
        cleaned = raw_line.strip()
        if not cleaned:
            continue
        m = line_re.match(cleaned)
        if not m:
            continue
        qty = int(m.group("qty"))
        rate = float(m.group("rate"))
        mrp = float(m.group("mrp")) if m.group("mrp") else 0.0
        total = round(qty * rate, 2)
        items.append({
            "rawMedicineName": m.group("name").strip(),
            "batchNumber": m.group("batch").upper(),
            "expiryDate": m.group("expiry"),
            "billedQtyUnits": qty,
            "freeQtyUnits": 0,
            "purchaseRatePerUnit": rate,
            "mrpPerUnit": mrp,
            "discountPct": 0.0,
            "gstRate": 0.0,
            "lineTotal": total,
            "confidence": 0.68 if mrp > 0 else 0.55,
            "mathValid": False,
            "requiresHumanReview": True,
        })
    if not items:
        warnings.append("No structured line items matched automatically; map invoice rows manually.")
    return {"items": items, "warnings": warnings}


def validate_line_math(qty: int, rate: float, disc_pct: float, gst_rate: float, line_total: float) -> bool:
    gross = qty * rate
    taxable = gross * (1.0 - disc_pct / 100.0)
    expected = round(taxable * (1.0 + gst_rate / 100.0), 2)
    return abs(expected - round(line_total, 2)) <= 1.5


def parse_csv_invoice(raw_bytes: bytes) -> Dict[str, Any]:
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    items: List[Dict[str, Any]] = []
    warnings: List[str] = []
    for idx, row in enumerate(reader, start=1):
        norm = {k.strip().lower(): (v.strip() if v else "") for k, v in row.items() if k}
        raw_name = norm.get("medicine") or norm.get("item") or norm.get("product") or ""
        raw_batch = norm.get("batch") or norm.get("batch_no") or ""
        raw_expiry = norm.get("expiry") or norm.get("expiry_date") or ""
        raw_qty = norm.get("qty") or norm.get("billed_qty") or ""
        raw_mrp = norm.get("mrp") or ""

        if not raw_name:
            warnings.append(f"Row {idx}: missing medicine name — human review required.")
        if not raw_batch:
            warnings.append(f"Row {idx} ({raw_name or 'unnamed'}): missing batch number — flagged for review.")
        if not raw_expiry:
            warnings.append(f"Row {idx} ({raw_name or 'unnamed'}): missing expiry date — flagged for review.")
        if not raw_qty:
            warnings.append(f"Row {idx} ({raw_name or 'unnamed'}): missing billed quantity — flagged for review.")

        qty = int(float(raw_qty)) if raw_qty else 0
        free_qty = int(float(norm.get("free") or norm.get("free_qty") or 0))
        rate = float(norm.get("rate") or norm.get("purchase_rate") or 0)
        mrp = float(raw_mrp) if raw_mrp else 0.0
        disc = float(norm.get("discount") or norm.get("discount_pct") or 0)
        gst = float(norm.get("gst") or norm.get("gst_rate") or 0)
        total = float(
            norm.get("total")
            or norm.get("line_total")
            or round(qty * rate * (1 - disc / 100) * (1 + gst / 100), 2)
        )
        missing_count = sum(1 for v in (raw_name, raw_batch, raw_expiry, raw_qty, raw_mrp) if not v)
        confidence = max(0.30, round(0.98 - missing_count * 0.15, 2))
        math_ok = validate_line_math(qty, rate, disc, gst, total) if qty > 0 else False

        items.append({
            "rawMedicineName": raw_name or "UNCERTAIN_MEDICINE_NAME",
            "batchNumber": raw_batch.upper() if raw_batch else "UNCERTAIN",
            "expiryDate": raw_expiry or None,
            "billedQtyUnits": qty,
            "freeQtyUnits": max(0, free_qty),
            "purchaseRatePerUnit": rate,
            "mrpPerUnit": mrp,
            "discountPct": disc,
            "gstRate": gst,
            "lineTotal": total,
            "confidence": confidence,
            "mathValid": math_ok,
            "requiresHumanReview": missing_count > 0 or not math_ok,
        })
    return {
        "ocrEngine": "csv-structured-parser",
        "overallConfidence": round(sum(i["confidence"] for i in items) / len(items), 2) if items else 0.0,
        "warnings": warnings,
        "items": items,
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "authConfigured": bool(OCR_SERVICE_TOKEN),
        "maxUploadBytes": MAX_UPLOAD_BYTES,
        "capabilities": {
            "csv": True,
            "xlsx": HAS_OPENPYXL,
            "pdfText": HAS_PDFPLUMBER,
            "paddleOcr": HAS_PADDLE,
        },
    }


@app.post("/ocr/extract", dependencies=[Depends(verify_internal_auth)])
async def extract_document(
    file: UploadFile = File(...),
    document_type: str = Form("PURCHASE_INVOICE"),
):
    raw = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) == 0:
        raise HTTPException(status_code=400, detail={"code": "EMPTY_FILE", "message": "Uploaded file is empty."})
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail={"code": "FILE_TOO_LARGE", "message": f"File exceeds limit of {MAX_UPLOAD_BYTES} bytes."},
        )

    filename = os.path.basename(file.filename or "")
    lower = filename.lower()
    validate_file_signature(filename, raw)

    if lower.endswith(".csv") or file.content_type == "text/csv":
        return parse_csv_invoice(raw)

    if lower.endswith(".xlsx") and HAS_OPENPYXL:
        wb = openpyxl.load_workbook(io.BytesIO(raw), data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True))
        if not rows or len(rows) < 2:
            return {"ocrEngine": "openpyxl", "overallConfidence": 0.0, "warnings": [], "items": []}
        headers = [str(h or "").strip().lower() for h in rows[0]]
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(headers)
        for r in rows[1:]:
            writer.writerow(["" if v is None else str(v) for v in r])
        parsed = parse_csv_invoice(buf.getvalue().encode("utf-8"))
        parsed["ocrEngine"] = "openpyxl"
        return parsed

    if lower.endswith(".pdf") and HAS_PDFPLUMBER:
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=True) as tmp:
            tmp.write(raw)
            tmp.flush()
            with pdfplumber.open(tmp.name) as pdf:
                text = "\n".join(page.extract_text() or "" for page in pdf.pages)
        parsed = parse_unstructured_invoice_text(text)
        return {
            "ocrEngine": "pdfplumber",
            "overallConfidence": 0.72 if parsed["items"] else (0.40 if text.strip() else 0.15),
            "warnings": parsed["warnings"],
            "rawText": text,
            "items": parsed["items"],
        }

    if HAS_PADDLE:
        ocr = PaddleOCR(use_angle_cls=True, lang="en")
        result = ocr.ocr(raw)
        lines = [line[1][0] for block in (result or []) for line in (block or [])]
        raw_text = "\n".join(lines)
        parsed = parse_unstructured_invoice_text(raw_text)
        return {
            "ocrEngine": "paddleocr",
            "overallConfidence": 0.65 if parsed["items"] else (0.35 if lines else 0.15),
            "warnings": parsed["warnings"],
            "rawText": raw_text,
            "items": parsed["items"],
        }

    raise HTTPException(
        status_code=503,
        detail={
            "code": "OCR_ENGINE_NOT_INSTALLED",
            "message": "Binary image/PDF OCR requires PaddleOCR/pdfplumber installed in ocr-service.",
        },
    )
