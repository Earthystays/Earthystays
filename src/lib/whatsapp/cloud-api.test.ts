/**
 * Tests for sendWhatsAppText() — the free-form-text sibling added to this
 * file for the auto-greeting feature. sendWhatsAppTemplate() is pre-existing
 * and already relied on in production (review automation); not retested
 * here since it's unchanged.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendWhatsAppText } from "./cloud-api";

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("WHATSAPP_CLOUD_TOKEN", "test-token");
  vi.stubEnv("WHATSAPP_CLOUD_PHONE_ID", "123456");
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sendWhatsAppText", () => {
  it("posts the correct free-form text payload to Meta's send endpoint", async () => {
    fetchMock.mockResolvedValue({ ok: true, text: async () => "{}" });

    const result = await sendWhatsAppText({ to: "9876543210", body: "Hi there!" });

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v21.0/123456/messages");
    expect(init.method).toBe("POST");
    expect(init.headers.authorization).toBe("Bearer test-token");
    const body = JSON.parse(init.body);
    expect(body).toEqual({
      messaging_product: "whatsapp",
      to: "919876543210", // bare 10-digit Indian number gets "91" prepended
      type: "text",
      text: { body: "Hi there!" },
    });
  });

  it("returns ok:false with Meta's error message when the send is rejected", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: { message: "Recipient phone number not in allowed list" } }),
    });

    const result = await sendWhatsAppText({ to: "9876543210", body: "Hi" });

    expect(result.ok).toBe(false);
    expect(result.error).toContain("Recipient phone number not in allowed list");
  });

  it("returns ok:false rather than throwing when fetch itself fails", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));

    const result = await sendWhatsAppText({ to: "9876543210", body: "Hi" });

    expect(result).toEqual({ ok: false, error: "network down" });
  });

  it("returns ok:false without calling fetch when the Cloud API isn't configured", async () => {
    vi.stubEnv("WHATSAPP_CLOUD_TOKEN", "");
    vi.stubEnv("WHATSAPP_CLOUD_PHONE_ID", "");

    const result = await sendWhatsAppText({ to: "9876543210", body: "Hi" });

    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
