/**
 * Review-request + review-reminder emails. Phase 1 (Guest Review
 * Automation). Hand-built HTML via escaped template literals — same reason
 * as booking-confirmation.tsx: this is imported from notify.ts, which the
 * Server Action / Route Handler graph reaches, and react-dom/server is a
 * hard build error on that path. Shares the exact brand palette/fonts and
 * outer table shell as booking-confirmation.tsx so every transactional
 * email looks like one family.
 */

const FOREST = "#3E4A3A";
const SAND = "#F2EEE6";
const TEXT_PRIMARY = "#2A2A2A";
const TEXT_MUTED = "#6B6459";
const BORDER = "#E3DCCB";
const WHITE = "#FFFFFF";
const TERRACOTTA = "#C66A41";

const FONT_BODY = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const FONT_HEADING = "Georgia, 'Times New Roman', Times, serif";

function esc(value: string): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type ReviewRequestEmailData = {
  guestFirstName: string;
  propertyName: string;
  propertyPlace: string | null;
  heroImageUrl: string | null;
  reviewUrl: string;
  logoUrl: string;
  siteUrl: string;
};

function shell(data: ReviewRequestEmailData, title: string, bodyRows: string): string {
  const heroImageBlock = data.heroImageUrl
    ? `
                    <tr>
                      <td style="padding:20px 28px 0 28px;">
                        <img src="${esc(data.heroImageUrl)}" alt="${esc(data.propertyName)}" width="544" style="display:block;width:100%;max-width:544px;height:auto;border-radius:10px;" />
                      </td>
                    </tr>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(title)}</title>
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
                    <img src="${esc(data.logoUrl)}" alt="Earthy Stays" width="120" style="display:block;" />
                  </td>
                </tr>
${heroImageBlock}
${bodyRows}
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

function ctaButton(reviewUrl: string): string {
  return `
                    <tr>
                      <td style="padding:22px 28px 0 28px;" align="center">
                        <table role="presentation" cellpadding="0" cellspacing="0">
                          <tbody>
                            <tr>
                              <td style="background-color:${TERRACOTTA};border-radius:999px;">
                                <a href="${esc(reviewUrl)}" style="display:inline-block;padding:13px 32px;font-family:${FONT_BODY};font-size:14px;font-weight:700;color:${WHITE};text-decoration:none;">Write your review</a>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding:10px 28px 0 28px;" align="center">
                        <p style="margin:0;font-family:${FONT_BODY};font-size:11px;color:${TEXT_MUTED};word-break:break-all;">Or paste this link into your browser: ${esc(reviewUrl)}</p>
                      </td>
                    </tr>`;
}

export function renderReviewRequestEmailHtml(data: ReviewRequestEmailData): string {
  const place = data.propertyPlace ? `, ${esc(data.propertyPlace)}` : "";
  const bodyRows = `
                <tr>
                  <td style="padding:22px 28px 0 28px;">
                    <p style="margin:0;font-family:${FONT_HEADING};font-size:22px;color:${FOREST};font-weight:700;">How was ${esc(data.propertyName)}?</p>
                    <p style="margin:10px 0 0 0;font-family:${FONT_BODY};font-size:14px;color:${TEXT_PRIMARY};line-height:1.6;">Hi ${esc(data.guestFirstName)}, thank you for staying with us${place}. We'd love to hear how it went — your review helps other travellers and takes under two minutes.</p>
                  </td>
                </tr>${ctaButton(data.reviewUrl)}
                <tr>
                  <td style="padding:18px 28px 0 28px;">
                    <p style="margin:0;font-family:${FONT_BODY};font-size:12.5px;color:${TEXT_MUTED};">This link is personal to your stay and stays valid for 30 days.</p>
                  </td>
                </tr>`;
  return shell(data, `How was ${data.propertyName}? — Earthy Stays`, bodyRows);
}

export function renderReviewReminderEmailHtml(data: ReviewRequestEmailData): string {
  const place = data.propertyPlace ? `, ${esc(data.propertyPlace)}` : "";
  const bodyRows = `
                <tr>
                  <td style="padding:22px 28px 0 28px;">
                    <p style="margin:0;font-family:${FONT_HEADING};font-size:22px;color:${FOREST};font-weight:700;">Still thinking it over?</p>
                    <p style="margin:10px 0 0 0;font-family:${FONT_BODY};font-size:14px;color:${TEXT_PRIMARY};line-height:1.6;">Hi ${esc(data.guestFirstName)}, just a quick reminder — we'd still love to hear about your stay${place}. It only takes a couple of minutes.</p>
                  </td>
                </tr>${ctaButton(data.reviewUrl)}
                <tr>
                  <td style="padding:18px 28px 0 28px;">
                    <p style="margin:0;font-family:${FONT_BODY};font-size:12.5px;color:${TEXT_MUTED};">Already left a review? You can ignore this — thank you!</p>
                  </td>
                </tr>`;
  return shell(data, `Still thinking it over? — Earthy Stays`, bodyRows);
}
