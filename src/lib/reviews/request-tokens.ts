/**
 * Secure review-request tokens. Phase 1 (Guest Review Automation).
 *
 * The raw token is the only thing ever placed in a guest-facing URL — it
 * carries no booking id, guest id, or other identifying data (opaque,
 * high-entropy, base64url).
 *
 * Two representations are stored, never the raw token itself:
 *   - `tokenHash` — SHA-256 hex digest, UNIQUE-indexed, used to look up a
 *     row from a guest's incoming request (one-way; a DB dump alone can't
 *     be replayed as a valid link, same as hashing an API key).
 *   - `tokenEncrypted` — AES-256-GCM ciphertext, decryptable ONLY with
 *     SESSION_SECRET (never stored alongside the data). This exists purely
 *     so the server can re-send the EXACT SAME working link on a retry or
 *     reminder, or when an admin clicks "resend" — rotating to a fresh
 *     token on every retry would silently break any copy of the link the
 *     guest already received on a channel that succeeded earlier. A DB dump
 *     without SESSION_SECRET (which lives only in server env, like the
 *     admin/session cookies it already signs) cannot recover a usable link
 *     from this column either.
 */
import { randomBytes, createHash, createCipheriv, createDecipheriv } from "crypto";
import { sessionSecret } from "@/lib/admin-session";

const TOKEN_BYTES = 32; // 256 bits of entropy
const ENC_ALGO = "aes-256-gcm";

/** A fresh, unguessable token for one review-request link. */
export function generateReviewToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** SHA-256 hex digest — the fast, one-way lookup key. */
export function hashReviewToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** 32-byte AES key derived from SESSION_SECRET — never stored. */
function encryptionKey(): Buffer {
  return createHash("sha256").update(sessionSecret()).update("review-request-token-v1").digest();
}

/** Reversible storage of the raw token, for internal resend use only. */
export function encryptReviewToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ENC_ALGO, encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}.${authTag.toString("hex")}.${ciphertext.toString("hex")}`;
}

/** Inverse of encryptReviewToken. Returns null on any tamper/format error
 *  rather than throwing — callers treat a failed decrypt as "can't resend
 *  this one, regenerate instead" rather than crashing the cron. */
export function decryptReviewToken(encrypted: string): string | null {
  try {
    const [ivHex, authTagHex, ciphertextHex] = encrypted.split(".");
    if (!ivHex || !authTagHex || !ciphertextHex) return null;
    const decipher = createDecipheriv(ENC_ALGO, encryptionKey(), Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextHex, "hex")),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  } catch {
    return null;
  }
}
