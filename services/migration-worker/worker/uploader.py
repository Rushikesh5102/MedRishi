"""Resumable HTTPS uploader from encrypted local staging to MedRishi Migration Agent API."""
import hashlib
import json
from typing import Any, Dict, List
import httpx


def pair_with_medrishi(
    api_base_url: str, pairing_code: str, hostname: str, source_software: str = "MARG_ERP"
) -> Dict[str, Any]:
    with httpx.Client(timeout=15.0) as client:
        res = client.post(
            f"{api_base_url.rstrip('/')}/migration-agent/pair",
            json={
                "pairingCode": pairing_code,
                "agentHostname": hostname,
                "sourceSoftware": source_software,
            },
        )
        res.raise_for_status()
        return res.json()["data"]


def upload_chunk_idempotent(
    api_base_url: str,
    session_id: str,
    agent_token: str,
    chunk_seq: int,
    entity_type: str,
    idempotency_key: str,
    rows: List[Dict[str, Any]],
) -> Dict[str, Any]:
    sha = hashlib.sha256(json.dumps(rows, separators=(",", ":")).encode("utf-8")).hexdigest()
    with httpx.Client(timeout=30.0) as client:
        res = client.post(
            f"{api_base_url.rstrip('/')}/migration-agent/sessions/{session_id}/chunks",
            headers={"Authorization": f"Bearer {agent_token}"},
            json={
                "chunkSeq": chunk_seq,
                "entityType": entity_type,
                "idempotencyKey": idempotency_key,
                "sha256Hash": sha,
                "rows": rows,
            },
        )
        res.raise_for_status()
        return res.json()["data"]
