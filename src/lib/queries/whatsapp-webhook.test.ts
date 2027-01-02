import { describe, expect, it } from "vitest";
import { createHmac } from "crypto";
import { isOptOutMessage, parseWhatsAppWebhookPayload, verifyWhatsAppSignature } from "./whatsapp-webhook";

function samplePayload(overrides: Partial<{ type: string; text: { body: string } }> = {}) {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA_ID",
        changes: [
          {
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "919876500000", phone_number_id: "PHONE_NUMBER_ID" },
              contacts: [{ profile: { name: "Priya" }, wa_id: "919876543210" }],
              messages: [
                {
                  from: "919876543210",
                  id: "wamid.ABC123",
                  timestamp: "1735200000",
                  type: "text",
                  text: { body: "Hi, is the villa available next weekend?" },
                  ...overrides,
                },
              ],
            },
            field: "messages",
          },
        ],
      },
    ],
  };
}

describe("parseWhatsAppWebhookPayload", () => {
  it("parses a valid single text message", () => {
    const result = parseWhatsAppWebhookPayload(samplePayload());
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      metaMessageId: "wamid.ABC123",
      phoneNumberId: "PHONE_NUMBER_ID",
      fromPhone: "919876543210",
      contactName: "Priya",
      body: "Hi, is the villa available next weekend?",
    });
    expect(result[0].timestamp).toEqual(new Date(1735200000 * 1000));
  });

  it("omits contactName when no matching contact profile is present", () => {
    const payload = samplePayload();
    payload.entry[0].changes[0].value.contacts = [];
    const result = parseWhatsAppWebhookPayload(payload);
    expect(result[0].contactName).toBeUndefined();
  });

  it("ignores non-text message types", () => {
    const result = parseWhatsAppWebhookPayload(samplePayload({ type: "image" }));
    expect(result).toHaveLength(0);
  });

  it("flattens multiple entries/changes/messages", () => {
    const a = samplePayload();
    const b = samplePayload();
    b.entry[0].changes[0].value.messages[0].id = "wamid.DEF456";
    const combined = { entry: [...a.entry, ...b.entry] };
    const result = parseWhatsAppWebhookPayload(combined);
    expect(result.map((m) => m.metaMessageId)).toEqual(["wamid.ABC123", "wamid.DEF456"]);
  });

  it.each([null, undefined, {}, { entry: "not-an-array" }, { entry: [{}] }, "a string", 42])(
    "returns an empty array for malformed input: %j",
    (input) => {
      expect(parseWhatsAppWebhookPayload(input)).toEqual([]);
    },
  );

  it("skips a message missing required fields rather than throwing", () => {
    const payload = samplePayload();
    // @ts-expect-error — deliberately mutating the test fixture
    delete payload.entry[0].changes[0].value.messages[0].text;
    expect(() => parseWhatsAppWebhookPayload(payload)).not.toThrow();
    expect(parseWhatsAppWebhookPayload(payload)).toEqual([]);
  });

  it("parses a button quick-reply tap (Broadcast Automation opt-out footer)", () => {
    const payload = samplePayload();
    const message = payload.entry[0].changes[0].value.messages[0] as Record<string, unknown>;
    delete message.text;
    message.type = "button";
    message.button = { text: "Stop promotions", payload: "STOP_PROMOTIONS" };
    const result = parseWhatsAppWebhookPayload(payload);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ type: "button", body: "Stop promotions", buttonPayload: "STOP_PROMOTIONS" });
  });
});

describe("isOptOutMessage", () => {
  it("recognizes the opt-out quick-reply payload", () => {
    expect(isOptOutMessage({ type: "button", body: "Stop promotions", buttonPayload: "STOP_PROMOTIONS" })).toBe(true);
  });

  it("ignores an unrelated button payload", () => {
    expect(isOptOutMessage({ type: "button", body: "Book now", buttonPayload: "BOOK_NOW" })).toBe(false);
  });

  it("recognizes a plain STOP reply, case-insensitively", () => {
    expect(isOptOutMessage({ type: "text", body: "STOP" })).toBe(true);
    expect(isOptOutMessage({ type: "text", body: "  stop  " })).toBe(true);
    expect(isOptOutMessage({ type: "text", body: "unsubscribe" })).toBe(true);
  });

  it("does not misfire on text that merely contains the word", () => {
    expect(isOptOutMessage({ type: "text", body: "stop by our villa this weekend?" })).toBe(false);
  });
});

describe("verifyWhatsAppSignature", () => {
  const secret = "test-app-secret";
  const body = JSON.stringify({ hello: "world" });

  function sign(b: string, s: string) {
    return `sha256=${createHmac("sha256", s).update(b, "utf8").digest("hex")}`;
  }

  it("accepts a correctly signed payload", () => {
    expect(verifyWhatsAppSignature(body, sign(body, secret), secret)).toBe(true);
  });

  it("rejects a tampered body", () => {
    const tampered = JSON.stringify({ hello: "tampered" });
    expect(verifyWhatsAppSignature(tampered, sign(body, secret), secret)).toBe(false);
  });

  it("rejects a signature made with the wrong secret", () => {
    expect(verifyWhatsAppSignature(body, sign(body, "wrong-secret"), secret)).toBe(false);
  });

  it("rejects a missing signature header", () => {
    expect(verifyWhatsAppSignature(body, null, secret)).toBe(false);
    expect(verifyWhatsAppSignature(body, undefined, secret)).toBe(false);
  });

  it("rejects a header without the sha256= prefix", () => {
    const raw = createHmac("sha256", secret).update(body, "utf8").digest("hex");
    expect(verifyWhatsAppSignature(body, raw, secret)).toBe(false);
  });
});
