/**
 * Legal entity details stamped on guest-facing invoices. No admin-settings
 * surface exists in this project for company-wide config (unlike
 * per-property fields, which live in data/villas.json) — these three facts
 * essentially never change, so env vars are the simplest honest home for
 * them rather than building a settings page for three static strings.
 *
 * GSTIN is optional on purpose: if unset, the invoice omits that line
 * entirely rather than showing a placeholder.
 */
export type CompanyConfig = {
  legalName: string;
  gstin: string | null;
  address: string;
  placeOfSupply: string;
  placeOfSupplyStateCode: string;
};

export function getCompanyConfig(): CompanyConfig {
  return {
    legalName: process.env.COMPANY_LEGAL_NAME ?? "Earthy Stays",
    gstin: process.env.COMPANY_GSTIN || null,
    address: process.env.COMPANY_ADDRESS ?? "",
    // Every current property is in Goa; revisit if that ever changes.
    placeOfSupply: "Goa",
    placeOfSupplyStateCode: "30",
  };
}
