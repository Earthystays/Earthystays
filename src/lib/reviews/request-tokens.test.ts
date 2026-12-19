import { describe, expect, it } from "vitest";
import {
  generateReviewToken,
  hashReviewToken,
  encryptReviewToken,
  decryptReviewToken,
} from "./request-tokens";

describe("review request tokens", () => {
  it("generates high-entropy, URL-safe tokens", () => {
    const token = generateReviewToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("never generates the same token twice", () => {
    const a = generateReviewToken();
    const b = generateReviewToken();
    expect(a).not.toBe(b);
  });

  it("hashes deterministically (same input -> same hash)", () => {
    const token = generateReviewToken();
    expect(hashReviewToken(token)).toBe(hashReviewToken(token));
  });

  it("produces different hashes for different tokens", () => {
    const a = generateReviewToken();
    const b = generateReviewToken();
    expect(hashReviewToken(a)).not.toBe(hashReviewToken(b));
  });

  it("never leaks the raw token into the hash (hash is a 64-char hex digest)", () => {
    const token = generateReviewToken();
    const hash = hashReviewToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
  });

  it("round-trips a token through encrypt/decrypt", () => {
    const token = generateReviewToken();
    const encrypted = encryptReviewToken(token);
    expect(decryptReviewToken(encrypted)).toBe(token);
  });

  it("never stores the raw token inside the ciphertext string", () => {
    const token = generateReviewToken();
    expect(encryptReviewToken(token)).not.toContain(token);
  });

  it("produces different ciphertext for the same token each time (random IV)", () => {
    const token = generateReviewToken();
    expect(encryptReviewToken(token)).not.toBe(encryptReviewToken(token));
  });

  it("rejects tampered ciphertext instead of returning wrong plaintext", () => {
    const token = generateReviewToken();
    const encrypted = encryptReviewToken(token);
    const [iv, authTag, ciphertext] = encrypted.split(".");
    const tampered = `${iv}.${authTag}.${ciphertext.slice(0, -2)}00`;
    expect(decryptReviewToken(tampered)).toBeNull();
  });

  it("rejects malformed input instead of throwing", () => {
    expect(decryptReviewToken("not-a-valid-token")).toBeNull();
  });
});
