import os
import tempfile
from pathlib import Path
from worker.adapters import extract_csv_rows, extract_sqlite_table_readonly
from worker.detector import detect_sources
from worker.staging import EncryptedStagingStore


def test_detector_finds_csv_and_sqlite_readonly():
    with tempfile.TemporaryDirectory() as tmpdir:
        csv_file = Path(tmpdir) / "medicines.csv"
        csv_file.write_text("localSku,brandName\nSKU1,Dolo 650\n", encoding="utf-8")
        found = detect_sources([tmpdir])
        assert any(d.software == "CSV_EXCEL" for d in found)


def test_sqlite_readonly_and_encrypted_staging_roundtrip():
    with tempfile.TemporaryDirectory() as tmpdir:
        src_db = Path(tmpdir) / "legacy_medisoft.sqlite"
        import sqlite3

        c = sqlite3.connect(str(src_db))
        c.execute("CREATE TABLE items (localSku TEXT, brandName TEXT)")
        c.execute("INSERT INTO items VALUES ('MED-1', 'Crocin 500')")
        c.commit()
        c.close()

        rows = extract_sqlite_table_readonly(str(src_db), "items")
        assert len(rows) == 1
        assert rows[0]["brandName"] == "Crocin 500"

        staging_db = Path(tmpdir) / "staging.db"
        key = os.urandom(32)
        store = EncryptedStagingStore(str(staging_db), key)
        store.stage_chunk(1, "MEDICINES", "01940000-0000-7000-8000-000000000001", rows)
        pending = store.get_pending_chunks()
        assert len(pending) == 1
        assert pending[0]["rows"][0]["localSku"] == "MED-1"
        store.mark_uploaded(1)
        assert store.get_pending_chunks() == []
        store.close()
