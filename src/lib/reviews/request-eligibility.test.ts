import { describe, expect, it } from "vitest";
import {
  MAX_SEND_ATTEMPTS,
  computeExpiresAt,
  canAttemptChannel,
  resolveWhatsappNumber,
  evaluateWhatsappEligibility,
  isReminderDue,
} from "./request-eligibility";

describe("computeExpiresAt", () => {
  it("adds the configured number of days to checkout", () => {
    const checkedOutAt = new Date("2026-01-01T10:00:00.000Z");
    const expires = computeExpiresAt(checkedOutAt, 30);
    expect(expires.toISOString()).toBe("2026-01-31T10:00:00.000Z");
  });
});

describe("canAttemptChannel", () => {
  it("allows a fresh, never-sent channel", () => {
    expect(canAttemptChannel(null, 0)).toBe(true);
  });

  it("refuses once a channel already succeeded", () => {
    expect(canAttemptChannel(new Date(), 1)).toBe(false);
  });

  it("refuses once attempts hit the cap", () => {
    expect(canAttemptChannel(null, MAX_SEND_ATTEMPTS)).toBe(false);
  });

  it("allows right up to (but not past) the cap", () => {
    expect(canAttemptChannel(null, MAX_SEND_ATTEMPTS - 1)).toBe(true);
  });
});

describe("resolveWhatsappNumber", () => {
  it("prefers the dedicated whatsapp field over phone", () => {
    expect(resolveWhatsappNumber({ whatsapp: "919000000001", phone: "919000000002" })).toBe("919000000001");
  });

  it("falls back to phone when whatsapp is unset", () => {
    expect(resolveWhatsappNumber({ whatsapp: null, phone: "919000000002" })).toBe("919000000002");
  });

  it("returns null when neither is set", () => {
    expect(resolveWhatsappNumber({ whatsapp: null, phone: null })).toBeNull();
  });

  it("treats a blank string the same as unset", () => {
    expect(resolveWhatsappNumber({ whatsapp: "   ", phone: "919000000002" })).toBe("919000000002");
  });
});

describe("evaluateWhatsappEligibility — requirement: WhatsApp only with consent, email independent", () => {
  it("skips (does not attempt) when the guest has not opted in", () => {
    const result = evaluateWhatsappEligibility(
      { whatsappOptIn: false, whatsapp: "919000000001" },
      true,
    );
    expect(result.attempt).toBe(false);
  });

  it("skips when the Cloud API isn't configured, even with consent", () => {
    const result = evaluateWhatsappEligibility(
      { whatsappOptIn: true, whatsapp: "919000000001" },
      false,
    );
    expect(result.attempt).toBe(false);
  });

  it("skips when consent is given but no number is on file", () => {
    const result = evaluateWhatsappEligibility({ whatsappOptIn: true, whatsapp: null, phone: null }, true);
    expect(result.attempt).toBe(false);
  });

  it("attempts only when consent, a number, and Cloud API config all line up", () => {
    const result = evaluateWhatsappEligibility(
      { whatsappOptIn: true, whatsapp: "919000000001" },
      true,
    );
    expect(result).toEqual({ attempt: true, to: "919000000001" });
  });
});

describe("isReminderDue", () => {
  const now = new Date("2026-01-10T00:00:00.000Z");

  it("is not due with no initial send on any channel", () => {
    expect(isReminderDue(null, null, 48, now)).toBe(false);
  });

  it("is not due before the delay has elapsed", () => {
    const sentAt = new Date(now.getTime() - 10 * 60 * 60 * 1000); // 10h ago
    expect(isReminderDue(sentAt, null, 48, now)).toBe(false);
  });

  it("is due once the delay has elapsed on the email channel alone", () => {
    const sentAt = new Date(now.getTime() - 49 * 60 * 60 * 1000); // 49h ago
    expect(isReminderDue(sentAt, null, 48, now)).toBe(true);
  });

  it("uses the EARLIEST successful channel, not the latest", () => {
    const earlyEmail = new Date(now.getTime() - 49 * 60 * 60 * 1000); // 49h ago -> due
    const lateWhatsapp = new Date(now.getTime() - 1 * 60 * 60 * 1000); // 1h ago -> not due alone
    expect(isReminderDue(earlyEmail, lateWhatsapp, 48, now)).toBe(true);
  });
});
