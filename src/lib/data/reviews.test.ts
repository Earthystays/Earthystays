import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoredReview } from "@/lib/reviews-shared";

const mockState: { reviews: StoredReview[] } = { reviews: [] };

vi.mock("@/lib/storage", () => ({
  readJsonSync: vi.fn(() => mockState.reviews),
  writeJson: vi.fn(async (_file: string, data: StoredReview[]) => {
    mockState.reviews = data;
  }),
}));

// Imported after the mock so submitReview picks up the mocked storage module.
const { submitReview, DuplicateBookingReviewError } = await import("./reviews");

const baseInput = {
  villaSlug: "test-villa",
  userId: "u1",
  guestName: "Test Guest",
  email: "guest@test.com",
  rating: 5,
  quote: "a".repeat(25),
};

describe("submitReview — Phase 2 duplicate-booking guard", () => {
  beforeEach(() => {
    mockState.reviews = [];
  });

  it("allows the first review submitted for a booking", async () => {
    const review = await submitReview({ ...baseInput, bookingId: "booking-1" });
    expect(review.bookingId).toBe("booking-1");
    expect(mockState.reviews).toHaveLength(1);
  });

  it("rejects a second review for the same bookingId", async () => {
    await submitReview({ ...baseInput, bookingId: "booking-1" });
    await expect(submitReview({ ...baseInput, bookingId: "booking-1" })).rejects.toThrow(
      DuplicateBookingReviewError,
    );
    // The rejected attempt must not have been persisted.
    expect(mockState.reviews).toHaveLength(1);
  });

  it("allows reviews for two different bookings", async () => {
    await submitReview({ ...baseInput, bookingId: "booking-1" });
    const second = await submitReview({ ...baseInput, bookingId: "booking-2" });
    expect(second.bookingId).toBe("booking-2");
    expect(mockState.reviews).toHaveLength(2);
  });

  it("never guards submissions with no bookingId (Phase 1 self-serve path, still reachable via the token flow's own checks)", async () => {
    await submitReview({ ...baseInput });
    const second = await submitReview({ ...baseInput });
    expect(mockState.reviews).toHaveLength(2);
    expect(second.bookingId).toBeUndefined();
  });
});
