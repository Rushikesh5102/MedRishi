import Link from 'next/link';
import type { Metadata } from 'next';
import { Badge, Card } from '@medrishi/ui';

export const metadata: Metadata = {
  title: 'Privacy Policy — MedRishi',
  description: 'Draft Privacy Policy describing data collection, processing, security, retention, and DPDP rights across MedRishi.',
};

const SECTIONS = [
  ['overview', '1. Overview & Operating Entity'],
  ['data-collected', '2. Information We Collect'],
  ['how-used', '3. How We Use Information'],
  ['ai-ocr', '4. AI & Automated Processing'],
  ['sharing', '5. Information Sharing'],
  ['security', '6. Security Controls'],
  ['retention', '7. Data Retention'],
  ['rights', '8. Your Privacy Rights & DPDP'],
  ['cookies', '9. Cookies & Sessions'],
  ['children', '10. Children & Minors'],
  ['updates', '11. Policy Updates & Contact'],
] as const;

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge tone="warning" className="mb-2">Draft v1.0-draft · Pending Legal Counsel Review</Badge>
          <h1 className="text-3xl font-bold tracking-tight">MedRishi Privacy Policy</h1>
          <p className="mt-1 text-xs text-slate-500">
            Effective Date: [EFFECTIVE_DATE] · Last Updated: 2026-12-21
          </p>
        </div>
        <Link href="/public/legal" className="text-xs font-medium text-teal-700 hover:underline">
          ← Legal &amp; Disclaimers
        </Link>
      </div>

      <Card className="p-4 text-xs">
        <div className="mb-2 font-semibold uppercase tracking-wide text-slate-500">Table of Contents</div>
        <ul className="grid gap-1 sm:grid-cols-2">
          {SECTIONS.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="text-teal-700 hover:underline dark:text-teal-400">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </Card>

      <div className="space-y-6 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <section id="overview" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">1. Overview &amp; Operating Entity</h2>
          <p>
            This Privacy Policy covers the MedRishi Public Portal (<code>/</code>, <code>/public/*</code>), Pharmacy Administration Portal (<code>/app/*</code>), and Developer Control Center (<code>/platform/*</code>). MedRishi is operated by <strong>[LEGAL_ENTITY_NAME]</strong>, registered at <strong>[REGISTERED_ADDRESS]</strong>.
          </p>
          <p>
            Privacy Contact: <strong>[PRIVACY_EMAIL]</strong> · Grievance Officer: <strong>[GRIEVANCE_OFFICER_NAME]</strong> (<strong>[GRIEVANCE_OFFICER_EMAIL]</strong>).
          </p>
        </section>

        <section id="data-collected" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">2. Information We Collect</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li><strong>Account &amp; Role Data:</strong> Name, email, mobile number, Argon2id-hashed password, TOTP MFA secret (encrypted), role and branch assignments.</li>
            <li><strong>Organization Data:</strong> Pharmacy legal name, branches, GSTIN, drug licence records (Form 20/21/20F/NDPS), supplier records.</li>
            <li><strong>Customer &amp; Prescription Data:</strong> Entered by pharmacies — name, encrypted phone, allergies (optional), DPDP transactional/marketing consent flags, prescription entries and pharmacist verification history.</li>
            <li><strong>Financial &amp; Transaction Data:</strong> Invoices, GRNs, returns, debit/credit notes, double-entry journal lines, payment method amounts (full card numbers are never stored).</li>
            <li><strong>Technical &amp; Audit Data:</strong> IP address, user-agent, correlation IDs, session identifiers, and immutable audit event logs.</li>
          </ul>
        </section>

        <section id="how-used" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">3. How We Use Information</h2>
          <p>
            Data is processed strictly to provide authentication, POS billing, FEFO inventory tracking, purchasing/GRN, statutory pharmacy registers, GST/double-entry accounting, document OCR review drafts, security auditing, and optional user-initiated communications (e.g., WhatsApp gated by explicit DPDP consent).
          </p>
        </section>

        <section id="ai-ocr" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">4. AI &amp; Automated Processing</h2>
          <p>
            MedRishi defaults to a <strong>local deterministic fallback</strong> (<code>DETERMINISTIC_LOCAL</code>) when no external LLM key is configured. If an organization enables an external AI provider (OpenAI / self-hosted vLLM), relevant factual context may be sent for synthesis. OCR extraction and AI outputs are advisory only, expose uncertainty flags, and require human verification before modifying stock, prescriptions, or financial records.
          </p>
        </section>

        <section id="sharing" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">5. Information Sharing</h2>
          <p>
            Private tenant records are never shared with other pharmacy organizations or exposed on the Public Portal. Limited sharing occurs only with authorized employees, configured infrastructure/service providers (hosting, optional Meta WhatsApp Cloud API, optional OCR/AI services), professional advisers, or authorities where required by law.
          </p>
        </section>

        <section id="security" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">6. Security Controls</h2>
          <p>
            Verified technical controls include Argon2id password hashing, AES-256-GCM field and backup encryption, separate Platform vs Tenant JWT domains, Redis session revocation, PostgreSQL <code>FORCE ROW LEVEL SECURITY</code> across tenant and catalog tables, immutable append-only audit/stock/accounting ledgers, Helmet security headers, and strict CORS allowlists.
          </p>
        </section>

        <section id="retention" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">7. Data Retention</h2>
          <p>
            Pharmacy, prescription, statutory register (Schedule H1/X/NDPS), GST, and financial ledger records are retained according to applicable Indian statutory retention rules and organization configuration. Statutory retention obligations may prevent erasure of historical transaction or audit records even when erasure of optional profile data is requested.
          </p>
        </section>

        <section id="rights" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">8. Your Privacy Rights &amp; DPDP</h2>
          <p>
            Subject to applicable Indian law (including the Digital Personal Data Protection Act, 2023 and applicable Rules), individuals may request access, correction, withdrawal of optional consent (including instant WhatsApp <code>STOP</code> opt-out), erasure of non-statutory data, or grievance redressal via <strong>[PRIVACY_EMAIL]</strong>.
          </p>
        </section>

        <section id="cookies" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">9. Cookies &amp; Sessions</h2>
          <p>
            MedRishi uses strictly necessary authentication/session storage (<code>httpOnly</code> refresh cookies and browser <code>sessionStorage</code> access tokens). No third-party advertising trackers are embedded.
          </p>
        </section>

        <section id="children" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">10. Children &amp; Minors</h2>
          <p>
            MedRishi is a B2B pharmacy platform and is not directed at children. Where a pharmacy processes prescriptions for a minor, the pharmacy acts as Data Fiduciary and must obtain verifiable consent from a parent or lawful guardian where legally required.
          </p>
        </section>

        <section id="updates" className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">11. Policy Updates &amp; Contact</h2>
          <p>
            Material updates will be published on this route with an updated effective date and version identifier. Questions may be directed to <strong>[PRIVACY_EMAIL]</strong>.
          </p>
        </section>
      </div>
    </main>
  );
}
