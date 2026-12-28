/**
 * Pure-logic tests for the (deliberately off-by-default) follow-up reminder
 * digest — mocks the DB reads and sendEmail entirely, so this never touches
 * the real database or Resend. See followup-reminders.ts for why this
 * feature ships disabled until FOLLOWUP_REMINDERS_ENABLED=true is set.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listFollowUps = vi.fn();
const listLeads = vi.fn();
const listStaff = vi.fn();
const sendEmail = vi.fn();

vi.mock("./service", () => ({
  listFollowUps: (...args: unknown[]) => listFollowUps(...args),
  listLeads: (...args: unknown[]) => listLeads(...args),
  listStaff: (...args: unknown[]) => listStaff(...args),
}));
vi.mock("@/lib/notify", () => ({
  sendEmail: (...args: unknown[]) => sendEmail(...args),
}));
vi.mock("@/lib/booking/dashboard", () => ({
  todayIST: () => "2027-01-15",
}));

const { runFollowUpReminderDigest, followUpRemindersEnabled } = await import("./followup-reminders");

describe("followUpRemindersEnabled", () => {
  afterEach(() => {
    delete process.env.FOLLOWUP_REMINDERS_ENABLED;
  });

  it("is false unless the env var is exactly \"true\"", () => {
    expect(followUpRemindersEnabled()).toBe(false);
    process.env.FOLLOWUP_REMINDERS_ENABLED = "1";
    expect(followUpRemindersEnabled()).toBe(false);
    process.env.FOLLOWUP_REMINDERS_ENABLED = "true";
    expect(followUpRemindersEnabled()).toBe(true);
  });
});

describe("runFollowUpReminderDigest", () => {
  beforeEach(() => {
    listFollowUps.mockReset();
    listLeads.mockReset();
    listStaff.mockReset();
    sendEmail.mockReset();
    sendEmail.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    delete process.env.FOLLOWUP_REMINDERS_ENABLED;
  });

  it("sends nothing and reports skipped when the flag is off", async () => {
    const result = await runFollowUpReminderDigest();
    expect(result).toEqual({ skipped: true, reason: expect.stringContaining("FOLLOWUP_REMINDERS_ENABLED") });
    expect(sendEmail).not.toHaveBeenCalled();
    expect(listFollowUps).not.toHaveBeenCalled();
  });

  it("groups overdue/today follow-ups by staff and skips staff with no email on file", async () => {
    process.env.FOLLOWUP_REMINDERS_ENABLED = "true";
    listStaff.mockResolvedValue([
      { id: "staff-1", name: "Priya Sharma", email: "priya@example.com" },
      { id: "staff-2", name: "Arjun Mehta", email: null },
    ]);
    listLeads.mockResolvedValue([
      { id: "lead-1", guestName: "Overdue Guest" },
      { id: "lead-2", guestName: "Today Guest" },
      { id: "lead-3", guestName: "Unrelated Guest For Staff 2" },
    ]);
    listFollowUps.mockResolvedValue([
      { leadId: "lead-1", dueAt: "2027-01-10", isCompleted: false, assignedStaffId: "staff-1", note: null }, // overdue
      { leadId: "lead-2", dueAt: "2027-01-15", isCompleted: false, assignedStaffId: "staff-1", note: "Call back" }, // today
      { leadId: "lead-3", dueAt: "2027-01-10", isCompleted: false, assignedStaffId: "staff-2", note: null }, // overdue, no email
      { leadId: "lead-1", dueAt: "2027-02-01", isCompleted: false, assignedStaffId: "staff-1", note: null }, // upcoming, excluded
      { leadId: "lead-1", dueAt: "2027-01-01", isCompleted: true, assignedStaffId: "staff-1", note: null }, // completed, excluded
    ]);

    const result = await runFollowUpReminderDigest();

    expect(result).toEqual({ skipped: false, staffEmailed: 1, staffSkippedNoEmail: 1, totalFollowUpsDue: 3 });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const [to, subject, lines] = sendEmail.mock.calls[0];
    expect(to).toBe("priya@example.com");
    expect(subject).toContain("2 follow-ups");
    expect(lines.join("\n")).toContain("Overdue Guest");
    expect(lines.join("\n")).toContain("Today Guest");
    expect(lines.join("\n")).toContain("Call back");
  });

  it("never invents an email address for staff with none on file", async () => {
    process.env.FOLLOWUP_REMINDERS_ENABLED = "true";
    listStaff.mockResolvedValue([{ id: "staff-1", name: "No Email Staff", email: null }]);
    listLeads.mockResolvedValue([{ id: "lead-1", guestName: "Guest" }]);
    listFollowUps.mockResolvedValue([
      { leadId: "lead-1", dueAt: "2027-01-10", isCompleted: false, assignedStaffId: "staff-1", note: null },
    ]);

    const result = await runFollowUpReminderDigest();
    expect(result).toEqual({ skipped: false, staffEmailed: 0, staffSkippedNoEmail: 1, totalFollowUpsDue: 1 });
    expect(sendEmail).not.toHaveBeenCalled();
  });
});
