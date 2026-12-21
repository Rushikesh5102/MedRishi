"""Read-only legacy pharmacy ERP detector."""
from dataclasses import dataclass
from pathlib import Path
from typing import List


@dataclass
class DetectedErpSource:
    software: str
    extraction_method: str
    location: str
    files_found: List[str]


DEFAULT_WINDOWS_PATHS = {
    "MARG_ERP": [r"C:\MargERP", r"D:\MargERP", r"C:\Marg"],
    "SWIL_RETAILGRAPH": [r"C:\SWIL", r"C:\RetailGraph"],
    "MEDISOFT": [r"C:\Medisoft", r"D:\Medisoft"],
}


def detect_sources(search_roots: List[str] | None = None) -> List[DetectedErpSource]:
    """Scan candidate directories in read-only mode without modifying any source files."""
    detected: List[DetectedErpSource] = []
    roots = search_roots or []

    for software, paths in DEFAULT_WINDOWS_PATHS.items():
        for p_str in paths:
            p = Path(p_str)
            if p.exists() and p.is_dir():
                dbf_files = [str(f) for f in p.rglob("*.dbf")][:20]
                sqlite_files = [str(f) for f in p.rglob("*.sqlite")][:20]
                if dbf_files or sqlite_files:
                    detected.append(
                        DetectedErpSource(
                            software=software,
                            extraction_method="DIRECT_DB_READONLY",
                            location=str(p),
                            files_found=dbf_files + sqlite_files,
                        )
                    )

    for root in roots:
        rp = Path(root)
        if not rp.exists() or not rp.is_dir():
            continue
        csvs = [str(f) for f in rp.glob("*.csv")]
        dbfs = [str(f) for f in rp.glob("*.dbf")]
        sqlites = [str(f) for f in rp.glob("*.sqlite")] + [str(f) for f in rp.glob("*.db")]
        if dbfs:
            detected.append(
                DetectedErpSource(
                    software="MARG_ERP",
                    extraction_method="DIRECT_DB_READONLY",
                    location=str(rp),
                    files_found=dbfs,
                )
            )
        if sqlites:
            detected.append(
                DetectedErpSource(
                    software="MEDISOFT",
                    extraction_method="DIRECT_DB_READONLY",
                    location=str(rp),
                    files_found=sqlites,
                )
            )
        if csvs:
            detected.append(
                DetectedErpSource(
                    software="CSV_EXCEL",
                    extraction_method="DOCUMENT_EXTRACT",
                    location=str(rp),
                    files_found=csvs,
                )
            )

    return detected
