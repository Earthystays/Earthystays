import { describe, expect, it } from "vitest";
import { renderReplyTemplate, QUICK_REPLY_CATEGORY_LABEL } from "./quick-reply-render";

describe("renderReplyTemplate", () => {
  it("substitutes known placeholders", () => {
    const out = renderReplyTemplate("Hi {guest_name}, {property_name} is ₹{price}/night.", {
      guestName: "Priya",
      propertyName: "Casa Azul",
      price: "20,000",
    });
    expect(out).toBe("Hi Priya, Casa Azul is ₹20,000/night.");
  });

  it("leaves a placeholder literal when its value is missing, rather than blanking it", () => {
    const out = renderReplyTemplate("Hi {guest_name}, for {number_of_guests} guests.", {
      guestName: "Priya",
    });
    expect(out).toBe("Hi {guest_name}, for {number_of_guests} guests.".replace("{guest_name}", "Priya"));
    expect(out).toContain("{number_of_guests}");
  });

  it("substitutes a placeholder repeated multiple times", () => {
    const out = renderReplyTemplate("{guest_name}, hello {guest_name}!", { guestName: "Priya" });
    expect(out).toBe("Priya, hello Priya!");
  });

  it("substitutes dates and guest count", () => {
    const out = renderReplyTemplate("{check_in} to {check_out}, {number_of_guests} guests", {
      checkIn: "2026-12-10",
      checkOut: "2026-12-13",
      numberOfGuests: 4,
    });
    expect(out).toBe("2026-12-10 to 2026-12-13, 4 guests");
  });
});

describe("QUICK_REPLY_CATEGORY_LABEL", () => {
  it("has a label for all 13 spec categories", () => {
    expect(Object.keys(QUICK_REPLY_CATEGORY_LABEL)).toHaveLength(13);
  });
});
