"""Encrypted local staging store (SQLite + AES-256-GCM) with resumable checkpoints."""
import json
import os
import sqlite3
from typing import Any, Dict, List, Optional
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class EncryptedStagingStore:
    def __init__(self, db_path: str, key_32_bytes: bytes) -> None:
        if len(key_32_bytes) != 32:
            raise ValueError("AES-256 key must be exactly 32 bytes.")
        self.db_path = db_path
        self._aes = AESGCM(key_32_bytes)
        self._conn = sqlite3.connect(db_path)
        self._init_schema()

    def _init_schema(self) -> None:
        self._conn.execute(
            """
            CREATE TABLE IF NOT EXISTS staged_chunks (
                chunk_seq INTEGER PRIMARY KEY,
                entity_type TEXT NOT NULL,
                idempotency_key TEXT NOT NULL,
                nonce BLOB NOT NULL,
                ciphertext BLOB NOT NULL,
                uploaded INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        self._conn.commit()

    def stage_chunk(
        self, chunk_seq: int, entity_type: str, idempotency_key: str, rows: List[Dict[str, Any]]
    ) -> None:
        nonce = os.urandom(12)
        plaintext = json.dumps(rows, default=str).encode("utf-8")
        ciphertext = self._aes.encrypt(nonce, plaintext, None)
        self._conn.execute(
            """
            INSERT OR IGNORE INTO staged_chunks (chunk_seq, entity_type, idempotency_key, nonce, ciphertext, uploaded)
            VALUES (?, ?, ?, ?, ?, 0)
            """,
            (chunk_seq, entity_type, idempotency_key, nonce, ciphertext),
        )
        self._conn.commit()

    def get_pending_chunks(self) -> List[Dict[str, Any]]:
        cur = self._conn.execute(
            "SELECT chunk_seq, entity_type, idempotency_key, nonce, ciphertext FROM staged_chunks WHERE uploaded = 0 ORDER BY chunk_seq ASC"
        )
        out: List[Dict[str, Any]] = []
        for chunk_seq, entity_type, idem_key, nonce, ciphertext in cur.fetchall():
            rows = json.loads(self._aes.decrypt(nonce, ciphertext, None).decode("utf-8"))
            out.append(
                {
                    "chunkSeq": chunk_seq,
                    "entityType": entity_type,
                    "idempotencyKey": idem_key,
                    "rows": rows,
                }
            )
        return out

    def mark_uploaded(self, chunk_seq: int) -> None:
        self._conn.execute("UPDATE staged_chunks SET uploaded = 1 WHERE chunk_seq = ?", (chunk_seq,))
        self._conn.commit()

    def close(self) -> None:
        self._conn.close()
