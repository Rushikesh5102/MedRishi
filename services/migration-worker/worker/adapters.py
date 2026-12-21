"""Read-only extraction adapters for legacy pharmacy databases and exports."""
import csv
import shutil
import sqlite3
import tempfile
from pathlib import Path
from typing import Any, Dict, List


def extract_csv_rows(csv_path: str) -> List[Dict[str, Any]]:
    """Read-only CSV extraction."""
    with open(csv_path, mode="r", encoding="utf-8-sig", newline="") as f:
        return [dict(row) for row in csv.DictReader(f)]


def extract_sqlite_table_readonly(db_path: str, table_name: str) -> List[Dict[str, Any]]:
    """Connects to SQLite strictly in read-only URI mode without altering source DB."""
    resolved = Path(db_path).resolve()
    uri = f"file:{resolved.as_posix()}?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    conn.row_factory = sqlite3.Row
    try:
        cur = conn.cursor()
        # Validate identifier safely
        if not table_name.replace("_", "").isalnum():
            raise ValueError(f"Unsafe table name: {table_name}")
        cur.execute(f"SELECT * FROM {table_name}")
        return [dict(row) for row in cur.fetchall()]
    finally:
        conn.close()


def extract_marg_dbf_readonly(dbf_path: str) -> List[Dict[str, Any]]:
    """Copies .dbf to a temporary read-only snapshot before parsing so live Marg locks are untouched."""
    from dbfread import DBF  # lazy import

    src = Path(dbf_path)
    with tempfile.TemporaryDirectory() as tmpdir:
        snap = Path(tmpdir) / src.name
        shutil.copy2(src, snap)
        table = DBF(str(snap), encoding="latin-1", ignore_missing_memofile=True)
        return [dict(rec) for rec in table]
