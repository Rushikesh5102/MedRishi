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
