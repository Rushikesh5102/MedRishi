# Global Medicine Data Strategy (MEDICINE_DATA_STRATEGY.md)

## 1. Core Principles
1. **Separation of Truth:** Global verified medicine intelligence (`catalog` schema) is completely decoupled from pharmacy-specific inventory (`tenant.tenant_medicines`, `tenant.inventory_batches`).
2. **Lawful Provenance Only:** Never scrape unauthorized consumer e-pharmacies (e.g., 1mg, PharmEasy) or promote unverified web search snippets into verified clinical/regulatory records.
3. **Human Governance:** AI assists in salt parsing, normalization, and duplicate detection, but **human reviewers in the Developer Control Center** approve new/modified global records and regulatory status changes.

---

## 2. Evaluation of Data Sources (Indian Market)

| Source | Type | Coverage & Strengths | Limitations & Licensing | MedRishi Role |
| :--- | :--- | :--- | :--- | :--- |
| **CDSCO Portal (`cdsco.gov.in`)** | Official Gov | New drug approvals, FDC approvals, banned/restricted drug circulars | Scattered PDFs/Excel files; no unified real-time REST API | Scheduled document ingestion + human curation for regulatory & ban status |
| **NPPA / IPDMS 2.0 / NLEM 2022 (`nppa.gov.in`)** | Official Gov | Official NLEM essential list & DPCO ceiling prices | Circular PDFs/Excel; limited open API endpoints | Authoritative source for `nppa_ceiling_price` & `is_nlem_scheduled` |
| **DrugSetu (`drugsetu.com`)** | Commercial API | Manufacturer-sourced Indian packs, salt composition, MRP, images, therapeutic class, side effects (Growth: ₹2,599/mo, 100k req/mo; Prof: ATC/NLEM/GTIN/NPPA coming) | Rate limits (1–2 req/s, 10–20 records/req); must confirm bulk caching/Public Portal redistribution rights via Enterprise agreement | **Primary Commercial Pack & Brand Feed** (subject to Enterprise licensing sign-off) |
| **MIMS / CIMS India** | Commercial API | Gold-standard Indian DDI, allergy, pregnancy/lactation clinical screening (JSON API) | Proprietary enterprise B2B SLA & custom pricing | **Clinical Safety Screening Add-on** (for Pharmacist Rx verification, not Public Portal) |
| **Manufacturer Catalogues / Authorised Distributors** | Direct B2B | Direct pack inserts, GTIN barcodes, PTR/PTS updates | Heterogeneous formats (PDF/CSV) | Onboarding partner portal / ingestion templates |
| **Controlled Web Search** | Discovery Only | Locating missing manufacturer pack inserts or official circulars | Unverified; prone to stale/wrong user blogs | Discovery aid for human curators only — **never auto-verified** |

---

## 3. Canonical Medicine Normalization Pipeline

To achieve 100% deterministic **Exact Composition Matching**, every incoming record is decomposed into:
1. **Active Ingredient Normalization:** Synonym resolution (`Paracetamol` == `Acetaminophen`, `Amoxycillin` == `Amoxicillin`) mapped to canonical INN IDs.
2. **Salt Form Extraction:** Distinguishes base molecule vs salt ester/hydrate (`Metoprolol Succinate` vs `Metoprolol Tartrate`; `Diclofenac Sodium` vs `Diclofenac Potassium`).
3. **Strength Standardization:** Converts units to canonical base (`1 g` → `1000 mg`, `500 mcg` vs `0.5 mg`) and distinguishes per-unit vs per-5ml liquid concentrations.
4. **Dosage Form & Release Characteristics:** Separates `Tablet` vs `Capsule` vs `Syrup`, and `IR` (Immediate Release) vs `SR/XR/ER/CR` (Sustained/Extended Release) vs `DR/EC` (Enteric Coated) vs `MD/DT` (Dispersible).
5. **Deterministic `composition_signature_hash`:** SHA-256 over canonically sorted `(ingredient_id, salt_form_id, normalized_strength, dosage_form, route, release_characteristic)`.

---

## 4. Global Medicine Data Synchronization Engine

```mermaid
flowchart LR
    SRC["Sources:\nCDSCO / NPPA / DrugSetu / Manufacturers"] --> ING["Ingestion Workers\n(Diff & Change Detection)"]
    ING --> NORM["Normalization & Deduplication\n(Salt Parser + Fuzzy Brand Match)"]
    NORM --> QUEUE["Verification Queue\n(Developer Control Center)"]
    QUEUE -->|Human Approve| CAT[("catalog Schema\nVerified Truth + Provenance")]
    QUEUE -->|Flagged| REV["Curator Investigation"]
    CAT --> MEILI["Meilisearch Index\n+ pgvector Embeddings"]
    CAT --> DELTA["Tenant Snapshot Sync\n& Ban/Recall Alerts"]
```

- **Change Detection:** Tracks new brands, composition reformulations, MRP/NPPA ceiling updates, and CDSCO ban/recall notifications.
- **Recall & Ban Propagation:** When a batch or product is marked `is_banned = true` or recalled in `catalog`, an immediate high-priority alert propagates to all affected pharmacy branches and freezes matching batches in POS until quarantined.
