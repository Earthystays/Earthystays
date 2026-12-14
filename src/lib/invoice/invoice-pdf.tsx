/**
 * The guest-facing PDF invoice — @react-pdf/renderer (pure JS, no native
 * binaries/Chromium; safe on the 1GB VPS). Uses only the 14 standard PDF
 * base fonts (Helvetica/Times) so nothing needs to be embedded — this
 * matches the brand's editorial-serif-for-headings feel closely enough
 * without a font-licensing/bundling side quest.
 *
 * Mirrors the admin "Pricing summary" breakdown exactly (same rupee figures
 * the booking detail page and the guest email show) — this is a rendering
 * of already-computed numbers, never a second calculation.
 */
import { Document, Page, View, Text, Image, StyleSheet } from "@react-pdf/renderer";
import type { CompanyConfig } from "./company-config";

export type InvoicePdfData = {
  invoiceNumber: string;
  invoiceDate: string; // formatted, e.g. "14 Dec 2026"
  bookingNumber: string;

  guestName: string;
  guestEmail: string | null;
  guestPhone: string | null;

  propertyName: string;
  propertyPlace: string | null;

  checkIn: string; // formatted
  checkOut: string; // formatted
  nights: number;
  guestsSummary: string;

  accommodationAmountRupees: number;
  discountRupees: number;
  additionalChargesRupees: number;
  gstRateBps: number;
  taxableAmountRupees: number | null;
  gstAmountRupees: number | null;
  finalAmountRupees: number;
  paidRupees: number;
  balanceDueRupees: number;
  securityDepositRupees: number;

  logoPngBase64: string;
};

const FOREST = "#3E4A3A";
const SAGE = "#7F8F6F";
const SAND = "#F2EEE6";
const TEXT_PRIMARY = "#2A2A2A";
const TEXT_MUTED = "#767064";
const BORDER = "#E3DCCB";

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: "Helvetica",
    fontSize: 9.5,
    color: TEXT_PRIMARY,
  },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  logo: { width: 90, height: 70, objectFit: "contain" },
  brandName: { fontFamily: "Times-Bold", fontSize: 22, color: FOREST, marginTop: 4 },
  brandTagline: { fontSize: 8, color: TEXT_MUTED, marginTop: 2 },
  badge: {
    backgroundColor: FOREST,
    color: "#FFFFFF",
    fontFamily: "Helvetica-Bold",
    fontSize: 10,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 3,
    alignSelf: "flex-end",
  },
  badgeSub: { fontSize: 7.5, color: TEXT_MUTED, marginTop: 3, textAlign: "right" },
  divider: { borderBottomWidth: 1, borderBottomColor: BORDER, marginTop: 16, marginBottom: 14 },
  twoCol: { flexDirection: "row", gap: 24 },
  col: { flex: 1 },
  label: { fontSize: 7.5, fontFamily: "Helvetica-Bold", color: TEXT_MUTED, letterSpacing: 0.5, marginBottom: 2 },
  value: { fontSize: 10, fontFamily: "Helvetica-Bold", color: TEXT_PRIMARY, marginBottom: 8 },
  valuePlain: { fontSize: 9.5, color: TEXT_PRIMARY, marginBottom: 2 },
  sectionTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    color: FOREST,
    backgroundColor: SAND,
    padding: 8,
    marginTop: 4,
  },
  bookingGrid: { flexDirection: "row", backgroundColor: SAND, padding: 10, marginBottom: 0 },
  bookingGridCell: { flex: 1 },
  table: { marginTop: 14 },
  tableHeaderRow: {
    flexDirection: "row",
    backgroundColor: FOREST,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  tableHeaderCellDesc: { flex: 3, color: "#FFFFFF", fontFamily: "Helvetica-Bold", fontSize: 9 },
  tableHeaderCellAmt: { flex: 1, color: "#FFFFFF", fontFamily: "Helvetica-Bold", fontSize: 9, textAlign: "right" },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  tableCellDesc: { flex: 3, fontSize: 9.5 },
  tableCellAmt: { flex: 1, fontSize: 9.5, textAlign: "right" },
  totalRow: { backgroundColor: SAND },
  totalCellDesc: { flex: 3, fontFamily: "Helvetica-Bold", fontSize: 10 },
  totalCellAmt: { flex: 1, fontFamily: "Helvetica-Bold", fontSize: 10, textAlign: "right" },
  mutedRow: { flexDirection: "row", paddingVertical: 5, paddingHorizontal: 8 },
  mutedCellDesc: { flex: 3, fontSize: 9.5, color: TEXT_MUTED },
  mutedCellAmt: { flex: 1, fontSize: 9.5, color: TEXT_MUTED, textAlign: "right" },
  depositBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: SAND,
    borderWidth: 1,
    borderColor: SAGE,
    borderRadius: 4,
    padding: 12,
    marginTop: 18,
  },
  depositTitle: { fontFamily: "Helvetica-Bold", fontSize: 9.5, color: FOREST },
  depositNote: { fontSize: 8, color: TEXT_MUTED, marginTop: 2, maxWidth: 360 },
  depositAmt: { fontFamily: "Helvetica-Bold", fontSize: 12, color: FOREST },
  terms: { marginTop: 24, fontSize: 7.5, color: TEXT_MUTED },
  termsItem: { marginBottom: 2 },
  footer: {
    marginTop: 18,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: BORDER,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  footerLegal: { fontSize: 7.5, color: TEXT_MUTED, maxWidth: 320 },
  thankYou: { fontFamily: "Times-Bold", fontSize: 16, color: FOREST, textAlign: "right" },
  thankYouSub: { fontSize: 8, color: TEXT_MUTED, textAlign: "right", marginTop: 2 },
});

function money(rupees: number): string {
  return `Rs. ${Math.round(rupees).toLocaleString("en-IN")}`;
}

export function InvoicePdfDocument({ data, company }: { data: InvoicePdfData; company: CompanyConfig }) {
  const hasGst = data.gstRateBps > 0 && data.taxableAmountRupees != null && data.gstAmountRupees != null;
  const gstPercent = (data.gstRateBps / 100).toFixed(2).replace(/\.00$/, "");

  return (
    <Document title={`Invoice ${data.invoiceNumber}`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer's
                own Image component, not an HTML <img>; it has no alt prop. */}
            <Image src={data.logoPngBase64} style={styles.logo} />
          </View>
          <View>
            <Text style={styles.badge}>TAX INVOICE</Text>
            <Text style={styles.badgeSub}>Original for Recipient</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={styles.label}>INVOICE NO.</Text>
            <Text style={styles.value}>{data.invoiceNumber}</Text>
            <Text style={styles.label}>INVOICE DATE</Text>
            <Text style={styles.value}>{data.invoiceDate}</Text>
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>BOOKING ID</Text>
            <Text style={styles.value}>{data.bookingNumber}</Text>
            <Text style={styles.label}>PLACE OF SUPPLY</Text>
            <Text style={styles.value}>
              {company.placeOfSupply} ({company.placeOfSupplyStateCode})
            </Text>
          </View>
        </View>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <Text style={styles.label}>BILL TO</Text>
            <Text style={styles.value}>{data.guestName}</Text>
            {data.guestEmail && <Text style={styles.valuePlain}>Email: {data.guestEmail}</Text>}
            {data.guestPhone && <Text style={styles.valuePlain}>Phone: {data.guestPhone}</Text>}
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>PROPERTY DETAILS</Text>
            <Text style={styles.value}>{data.propertyName}</Text>
            {data.propertyPlace && <Text style={styles.valuePlain}>{data.propertyPlace}</Text>}
          </View>
        </View>

        <Text style={styles.sectionTitle}>BOOKING DETAILS</Text>
        <View style={styles.bookingGrid}>
          <View style={styles.bookingGridCell}>
            <Text style={styles.label}>CHECK-IN</Text>
            <Text style={styles.valuePlain}>{data.checkIn}</Text>
          </View>
          <View style={styles.bookingGridCell}>
            <Text style={styles.label}>CHECK-OUT</Text>
            <Text style={styles.valuePlain}>{data.checkOut}</Text>
          </View>
          <View style={styles.bookingGridCell}>
            <Text style={styles.label}>NIGHTS</Text>
            <Text style={styles.valuePlain}>{data.nights}</Text>
          </View>
          <View style={styles.bookingGridCell}>
            <Text style={styles.label}>GUESTS</Text>
            <Text style={styles.valuePlain}>{data.guestsSummary}</Text>
          </View>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeaderRow}>
            <Text style={styles.tableHeaderCellDesc}>Description</Text>
            <Text style={styles.tableHeaderCellAmt}>Amount (Rs.)</Text>
          </View>

          <View style={styles.tableRow}>
            <Text style={styles.tableCellDesc}>
              Accommodation Charges ({data.nights} Night{data.nights === 1 ? "" : "s"})
            </Text>
            <Text style={styles.tableCellAmt}>{money(data.accommodationAmountRupees)}</Text>
          </View>

          {data.discountRupees > 0 && (
            <View style={styles.tableRow}>
              <Text style={styles.tableCellDesc}>Discount</Text>
              <Text style={styles.tableCellAmt}>-{money(data.discountRupees)}</Text>
            </View>
          )}

          {data.additionalChargesRupees > 0 && (
            <View style={styles.tableRow}>
              <Text style={styles.tableCellDesc}>Additional Charges</Text>
              <Text style={styles.tableCellAmt}>{money(data.additionalChargesRupees)}</Text>
            </View>
          )}

          {hasGst && (
            <>
              <View style={styles.mutedRow}>
                <Text style={styles.mutedCellDesc}>Taxable Amount</Text>
                <Text style={styles.mutedCellAmt}>{money(data.taxableAmountRupees!)}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={styles.tableCellDesc}>GST ({gstPercent}%)</Text>
                <Text style={styles.tableCellAmt}>{money(data.gstAmountRupees!)}</Text>
              </View>
            </>
          )}

          <View style={[styles.tableRow, styles.totalRow]}>
            <Text style={styles.totalCellDesc}>Total Booking Amount</Text>
            <Text style={styles.totalCellAmt}>{money(data.finalAmountRupees)}</Text>
          </View>

          <View style={styles.mutedRow}>
            <Text style={styles.mutedCellDesc}>Amount Received</Text>
            <Text style={styles.mutedCellAmt}>{money(data.paidRupees)}</Text>
          </View>
          <View style={[styles.tableRow, styles.totalRow]}>
            <Text style={styles.totalCellDesc}>Balance Before Check-in</Text>
            <Text style={styles.totalCellAmt}>{money(Math.max(data.balanceDueRupees, 0))}</Text>
          </View>
        </View>

        {data.securityDepositRupees > 0 && (
          <View style={styles.depositBox}>
            <View>
              <Text style={styles.depositTitle}>Refundable Security Deposit (Separate)</Text>
              <Text style={styles.depositNote}>
                To be collected at check-in and refunded after check-out, subject to no damage to the property.
              </Text>
            </View>
            <Text style={styles.depositAmt}>{money(data.securityDepositRupees)}</Text>
          </View>
        )}

        <View style={styles.terms}>
          <Text style={styles.termsItem}>Terms:</Text>
          <Text style={styles.termsItem}>- This is a GST invoice.</Text>
          <Text style={styles.termsItem}>- The security deposit is not part of the booking amount.</Text>
          <Text style={styles.termsItem}>- All amounts are in INR (Rs.).</Text>
          {company.address ? (
            <Text style={styles.termsItem}>- For any assistance, contact us at reservations@earthystays.com</Text>
          ) : null}
        </View>

        <View style={styles.footer}>
          <View style={styles.footerLegal}>
            <Text>{company.legalName}</Text>
            {company.address ? <Text>{company.address}</Text> : null}
            {company.gstin ? <Text>GSTIN: {company.gstin}</Text> : null}
          </View>
          <View>
            <Text style={styles.thankYou}>Thank You!</Text>
            <Text style={styles.thankYouSub}>Team Earthy Stays</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
