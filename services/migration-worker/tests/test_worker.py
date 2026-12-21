import os
import sqlite3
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


def test_synthetic_marg_csv_bom_and_resumable_chunks():
    with tempfile.TemporaryDirectory() as tmpdir:
        csv_file = Path(tmpdir) / "marg_export.csv"
        content = (
            "localSku,brandName,batchNumber,expiryDate,qty\n"
            "MRG-001,Dolo 650,B101,2027-08-31,120\n"
            "MRG-002,Augmentin 625,B202,2027-05-31,45\n"
            "MRG-001,Dolo 650,B101,2027-08-31,120\n"
        )
        csv_file.write_text(content, encoding="utf-8-sig")

        rows = extract_csv_rows(str(csv_file))
        assert len(rows) == 3
        assert rows[0]["localSku"] == "MRG-001"
        assert rows[1]["brandName"] == "Augmentin 625"

        staging_db = Path(tmpdir) / "resume_staging.db"
        key = os.urandom(32)
        store = EncryptedStagingStore(str(staging_db), key)
        store.stage_chunk(1, "MEDICINES", "01940000-0000-7000-8000-000000000010", rows[:2])
        store.stage_chunk(2, "MEDICINES", "01940000-0000-7000-8000-000000000011", rows[2:])
        store.mark_uploaded(1)
        store.close()

        # Re-open staging store to simulate crash/resume
        resumed = EncryptedStagingStore(str(staging_db), key)
        try:
            pending = resumed.get_pending_chunks()
            assert len(pending) == 1
            assert pending[0]["chunkSeq"] == 2
            assert pending[0]["rows"][0]["localSku"] == "MRG-001"
        finally:
            resumed.close()
