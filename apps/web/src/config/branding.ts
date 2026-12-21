/**
 * Centralized Branding & Copyright Configuration — Single Source of Truth.
 * NOTE: Do NOT add the ® symbol unless official trademark registration is granted.
 */
const CURRENT_YEAR = new Date().getFullYear();

export const BRANDING = {
  productName: 'MedRishi',
  parentBrand: 'Rushimuni Technologies',
  fullAttribution: 'MedRishi by Rushimuni Technologies',
  documentAttribution: 'Powered by MedRishi — by Rushimuni Technologies',
  generatedAttribution: 'Generated using MedRishi — by Rushimuni Technologies',
  copyrightHolder: 'Rushimuni Technologies',
  copyrightYear: CURRENT_YEAR,
  copyrightNotice: `© ${CURRENT_YEAR} Rushimuni Technologies. All rights reserved.`,
  watermarks: {
    default: 'MedRishi | Rushimuni Technologies',
    confidential: 'CONFIDENTIAL | MedRishi by Rushimuni Technologies',
    draft: 'DRAFT — NOT APPROVED',
    pending: 'PENDING APPROVAL',
    test: 'TEST DOCUMENT — NOT FOR COMMERCIAL USE',
  },
  legalPlaceholders: {
    legalEmail: '[LEGAL_EMAIL]',
    privacyEmail: '[PRIVACY_EMAIL]',
    websiteUrl: '[OFFICIAL_WEBSITE_URL]',
  },
} as const;
