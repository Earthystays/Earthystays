import { describe, expect, it } from "vitest";
import { bucketFollowUp } from "./follow-up-buckets";

describe("bucketFollowUp", () => {
  const today = "2026-12-26";

  it("buckets a completed follow-up as completed regardless of date", () => {
    expect(bucketFollowUp("2026-01-01", true, today)).toBe("completed");
    expect(bucketFollowUp("2027-01-01", true, today)).toBe("completed");
  });

  it("buckets a past, incomplete due date as overdue", () => {
    expect(bucketFollowUp("2026-12-25", false, today)).toBe("overdue");
  });

  it("buckets today's due date as today", () => {
    expect(bucketFollowUp("2026-12-26", false, today)).toBe("today");
  });

  it("buckets a future due date as upcoming", () => {
    expect(bucketFollowUp("2026-12-27", false, today)).toBe("upcoming");
  });
});
