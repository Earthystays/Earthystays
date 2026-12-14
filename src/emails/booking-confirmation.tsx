/**
 * Booking confirmation email — hand-built HTML via escaped template
 * literals, NOT JSX/react-dom/server. Next's App Router build rejects any
 * module reachable from a Server Component/Route Handler/Server Action that
 * imports react-dom/server ("renders or returns the content directly as a
 * Server Component instead"), and this is imported from notify.ts which is
 * imported from the admin bookings server actions — so renderToStaticMarkup
 * is a hard build error here, not just a style choice. Table-based layout,
 * every style inline, no external CSS/JS, so it survives Gmail/Outlook/Apple
 * Mail's HTML sanitizers intact. The logo is a hosted HTTPS image
 * (public/brand/logo-email.png, committed, pre-resized) rather than inlined
 * base64 — simpler and more reliable across clients than CID embedding.
 */

const FOREST = "#3E4A3A";
const SAGE = "#7F8F6F";
const SAND = "#F2EEE6";
const TEXT_PRIMARY = "#2A2A2A";
const TEXT_MUTED = "#6B6459";
const BORDER = "#E3DCCB";
const WHITE = "#FFFFFF";

const FONT_BODY = "'Helvetica Neue', Helvetica, Arial, sans-serif";
// DM Serif Display isn't installable in email clients — this fallback stack
// at least lands on a serif face everywhere, matching the brand's intent
// per the spec ("use email-safe fallbacks").
const FONT_HEADING = "Georgia, 'Times New Roman', Times, serif";

export type BookingConfirmationEmailData = {
  guestFirstName: string;
  propertyName: string;
  propertyPlace: string | null;
  heroImageUrl: string | null;
  checkIn: string; // formatted
  checkOut: string; // formatted
  nights: number;
  bookingNumber: string;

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

  houseRules: string[];
  confirmationEmailNote: string | null;
  invoiceAttached: boolean;

  logoUrl: string;
  siteUrl: string;
};

/** Every piece of guest- or admin-supplied text funnels through this before
 *  landing in the HTML — house rules, property notes, and names all come
 *  from form input that ends up verbatim in an email body. */
function esc(value: string | number): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function money(rupees: number): string {
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

function summaryRow(label: string, value: string, opts?: { muted?: boolean; bold?: boolean }): string {
  const color = opts?.muted ? TEXT_MUTED : TEXT_PRIMARY;
  const weight = opts?.bold ? 700 : 400;
  return `
    <tr>
      <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:${color};font-weight:${weight};">${esc(label)}</td>
      <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:${color};font-weight:${weight};text-align:right;">${esc(value)}</td>
    </tr>`;
}

export function renderBookingConfirmationEmailHtml(data: BookingConfirmationEmailData): string {
  const hasGst = data.gstRateBps > 0 && data.taxableAmountRupees != null && data.gstAmountRupees != null;
  const gstPercent = (data.gstRateBps / 100).toFixed(2).replace(/\.00$/, "");
  const fullyPaid = data.balanceDueRupees <= 0;
  const houseRules = data.houseRules.filter((r) => r.trim());

  const heroImageBlock = data.heroImageUrl
    ? `
                    <tr>
                      <td style="padding:20px 28px 0 28px;">
                        <img src="${esc(data.heroImageUrl)}" alt="${esc(data.propertyName)}" width="544" style="display:block;width:100%;max-width:544px;height:auto;border-radius:10px;" />
                      </td>
                    </tr>`
    : "";

  const propertyPlaceLine = data.propertyPlace
    ? `<p style="margin:2px 0 0 0;font-family:${FONT_BODY};font-size:12.5px;color:${TEXT_MUTED};">${esc(data.propertyPlace)}</p>`
    : "";

  const discountRow = data.discountRupees > 0 ? summaryRow("Discount", `−${money(data.discountRupees)}`) : "";
  const additionalChargesRow =
    data.additionalChargesRupees > 0 ? summaryRow("Additional charges", money(data.additionalChargesRupees)) : "";
  const gstRow = hasGst ? summaryRow(`GST (${gstPercent}%)`, money(data.gstAmountRupees!)) : "";

  const securityDepositBlock =
    data.securityDepositRupees > 0
      ? `
                    <tr>
                      <td style="padding:12px 28px 0 28px;">
                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${SAGE};background-color:${SAND};border-radius:8px;">
                          <tbody>
                            <tr>
                              <td style="padding:10px 14px;">
                                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                                  <tbody>
                                    <tr>
                                      <td style="font-family:${FONT_BODY};font-size:12.5px;font-weight:700;color:${FOREST};">Refundable security deposit: ${esc(money(data.securityDepositRupees))}</td>
                                    </tr>
                                    <tr>
                                      <td style="font-family:${FONT_BODY};font-size:11.5px;color:${TEXT_MUTED};padding-top:3px;">To be paid separately at check-in and refunded after check-out, subject to no damage.</td>
                                    </tr>
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>`
      : "";

  const invoiceAttachedBlock = data.invoiceAttached
    ? `
                    <tr>
                      <td style="padding:16px 28px 0 28px;">
                        <p style="margin:0;font-family:${FONT_BODY};font-size:12.5px;color:${TEXT_MUTED};">📄 Your detailed tax invoice is attached to this email as a PDF.</p>
                      </td>
                    </tr>`
    : "";

  const houseRulesBlock = houseRules.length
    ? `
                    <tr>
                      <td style="padding:20px 28px 0 28px;">
                        <p style="margin:0 0 8px 0;font-family:${FONT_HEADING};font-size:15px;color:${TEXT_PRIMARY};font-weight:700;">House Rules</p>
                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                          <tbody>
                            ${houseRules
                              .map(
                                (rule) =>
                                  `<tr><td style="font-family:${FONT_BODY};font-size:13px;color:${TEXT_PRIMARY};padding:2px 0;line-height:1.5;">• ${esc(rule)}</td></tr>`,
                              )
                              .join("")}
                          </tbody>
                        </table>
                      </td>
                    </tr>`
    : "";

  const noteBlock = data.confirmationEmailNote
    ? `
                    <tr>
                      <td style="padding:16px 28px 0 28px;">
                        <p style="margin:0;font-family:${FONT_BODY};font-size:13px;color:${TEXT_PRIMARY};line-height:1.6;white-space:pre-line;">${esc(data.confirmationEmailNote)}</p>
                      </td>
                    </tr>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(`Booking confirmed — ${data.propertyName}`)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:${SAND};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${SAND};">
      <tbody>
        <tr>
          <td align="center" style="padding:24px 12px;">
            <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:${WHITE};border-radius:12px;overflow:hidden;">
              <tbody>
                <tr>
                  <td style="padding:24px 28px 0 28px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                      <tbody>
                        <tr>
                          <td>
                            <img src="${esc(data.logoUrl)}" alt="Earthy Stays" width="120" style="display:block;" />
                          </td>
                          <td align="right">
                            <table role="presentation" cellpadding="0" cellspacing="0">
                              <tbody>
                                <tr>
                                  <td style="background-color:#D8E9DD;color:#3E6B4C;font-family:${FONT_BODY};font-size:12px;font-weight:700;padding:6px 12px;border-radius:999px;">✓ Booking Confirmed</td>
                                </tr>
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
${heroImageBlock}
                <tr>
                  <td style="padding:22px 28px 0 28px;">
                    <p style="margin:0;font-family:${FONT_HEADING};font-size:24px;color:${FOREST};font-weight:700;">Your getaway is confirmed!</p>
                    <p style="margin:10px 0 0 0;font-family:${FONT_BODY};font-size:14px;color:${TEXT_PRIMARY};line-height:1.6;">Hi ${esc(data.guestFirstName)}, we&#39;re excited to host you at Earthy Stays. Your booking is confirmed and we can&#39;t wait to welcome you to ${esc(data.propertyPlace ?? "your stay")}.</p>
                  </td>
                </tr>

                <tr>
                  <td style="padding:18px 28px 0 28px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BORDER};border-radius:10px;">
                      <tbody>
                        <tr>
                          <td style="padding:16px;">
                            <p style="margin:0;font-family:${FONT_HEADING};font-size:17px;color:${TEXT_PRIMARY};font-weight:700;">${esc(data.propertyName)}</p>
                            ${propertyPlaceLine}
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;">
                              <tbody>
                                <tr>
                                  <td style="font-family:${FONT_BODY};font-size:11px;color:${TEXT_MUTED};">CHECK-IN</td>
                                  <td style="font-family:${FONT_BODY};font-size:11px;color:${TEXT_MUTED};">CHECK-OUT</td>
                                  <td style="font-family:${FONT_BODY};font-size:11px;color:${TEXT_MUTED};">NIGHTS</td>
                                </tr>
                                <tr>
                                  <td style="font-family:${FONT_BODY};font-size:13.5px;color:${TEXT_PRIMARY};font-weight:700;padding-top:2px;">${esc(data.checkIn)}</td>
                                  <td style="font-family:${FONT_BODY};font-size:13.5px;color:${TEXT_PRIMARY};font-weight:700;padding-top:2px;">${esc(data.checkOut)}</td>
                                  <td style="font-family:${FONT_BODY};font-size:13.5px;color:${TEXT_PRIMARY};font-weight:700;padding-top:2px;">${esc(data.nights)}</td>
                                </tr>
                              </tbody>
                            </table>
                          </td>
                        </tr>
                        <tr>
                          <td style="background-color:${SAND};padding:10px 16px;font-family:${FONT_BODY};font-size:12.5px;color:${TEXT_MUTED};">Booking ID&nbsp;&nbsp;<span style="color:${TEXT_PRIMARY};font-weight:700;">${esc(data.bookingNumber)}</span></td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>

                <tr>
                  <td style="padding:22px 28px 0 28px;">
                    <p style="margin:0 0 10px 0;font-family:${FONT_HEADING};font-size:16px;color:${TEXT_PRIMARY};font-weight:700;">Payment Summary</p>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                      <tbody>
                        ${summaryRow("Accommodation", money(data.accommodationAmountRupees))}
                        ${discountRow}
                        ${additionalChargesRow}
                        ${gstRow}
                      </tbody>
                    </table>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;border-top:1px solid ${BORDER};padding-top:6px;">
                      <tbody>
                        ${summaryRow("Total Booking Amount", money(data.finalAmountRupees), { bold: true })}
                        ${summaryRow("Amount Paid", money(data.paidRupees), { muted: true })}
                      </tbody>
                    </table>
                  </td>
                </tr>

                <tr>
                  <td style="padding:12px 28px 0 28px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${fullyPaid ? "#D8E9DD" : "#F5E3CC"};border-radius:8px;">
                      <tbody>
                        <tr>
                          <td style="padding:10px 14px;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                              <tbody>
                                <tr>
                                  <td style="font-family:${FONT_BODY};font-size:13px;font-weight:700;color:${fullyPaid ? "#3E6B4C" : "#B36B1E"};">${fullyPaid ? "Fully paid" : "Balance due before check-in"}</td>
                                  <td align="right" style="font-family:${FONT_BODY};font-size:14px;font-weight:700;color:${fullyPaid ? "#3E6B4C" : "#B36B1E"};">${esc(money(Math.max(data.balanceDueRupees, 0)))}</td>
                                </tr>
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
${securityDepositBlock}
${invoiceAttachedBlock}
${houseRulesBlock}
${noteBlock}
                <tr>
                  <td style="padding:22px 28px 0 28px;">
                    <p style="margin:0;font-family:${FONT_BODY};font-size:13px;color:${TEXT_PRIMARY};line-height:1.6;">Questions before your stay? Just reply to this email and our team will help.</p>
                  </td>
                </tr>

                <tr>
                  <td style="padding:26px 28px 28px 28px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${BORDER};padding-top:16px;margin-top:6px;">
                      <tbody>
                        <tr>
                          <td align="center">
                            <p style="margin:0;font-family:${FONT_HEADING};font-size:15px;color:${FOREST};font-weight:700;">Earthy Stays</p>
                            <p style="margin:4px 0 0 0;font-family:${FONT_BODY};font-size:11.5px;color:${TEXT_MUTED};">Stay closer to nature.</p>
                            <p style="margin:6px 0 0 0;font-family:${FONT_BODY};font-size:11px;color:${TEXT_MUTED};">${esc(data.siteUrl.replace(/^https?:\/\//, ""))}</p>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  </body>
</html>`;
}
