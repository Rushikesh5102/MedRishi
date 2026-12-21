# Third-Party Notices

MedRishi incorporates open-source software libraries installed via `pnpm` and `pip`. Each package remains governed by its respective licence in its distribution metadata (e.g., MIT, Apache-2.0, BSD-3-Clause, ISC).

Major runtime & tooling dependencies include:
- **Next.js / React / TypeScript / Tailwind CSS** (MIT / Apache-2.0)
- **NestJS** (MIT)
- **Prisma ORM** (Apache-2.0)
- **PostgreSQL / pgvector / Redis** (PostgreSQL / BSD-3-Clause)
- **Zod / Vitest / Playwright / Lucide** (MIT / ISC / Apache-2.0)
- **Python (`fastapi`, `cryptography`, `httpx`, `dbfread`, `openpyxl`, `pytest`)** (MIT / Apache-2.0 / BSD)

Run `pnpm licenses list` or inspect `node_modules` / `.venv` package metadata prior to commercial distribution for the exact generated licence manifest.

## Public-Domain & Open-Source Medicine Reference Datasets

- **junioralive / Indian-Medicine-Dataset** (`https://github.com/junioralive/Indian-Medicine-Dataset`) — **MIT License**, Copyright (c) 2024 JuniorAlive. Used strictly for Indian brand names, manufacturers, pack-size labels, salt compositions, and educational usage/side-effect summaries. **Prices from this dataset are intentionally excluded.**
- **U.S. OpenFDA Drug NDC API** (`https://api.fda.gov/drug/ndc.json`) — **CC0 1.0 Public Domain Dedication**.
- **NIH National Library of Medicine — RxNorm / RxNav & DailyMed SPL APIs** — **U.S. Public Domain**.
- **NCBI PubChem PUG REST API** — **U.S. Public Domain**.

*Educational & reference metadata only — verify printed strip MRP, active composition, and statutory prescription schedule before dispensing.*
