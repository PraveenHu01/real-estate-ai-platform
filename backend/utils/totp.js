const crypto = require('crypto');

// TOTP (RFC 6238) over HMAC-SHA1 — the algorithm every authenticator app
// (Google Authenticator, Authy, 1Password) implements.
//
// Built on node:crypto rather than pulling in a TOTP package: the entire spec
// is a counter, an HMAC and a truncation, and the only other piece needed is
// the base32 alphabet for the otpauth:// URI. Verified against the RFC 6238
// Appendix B test vectors by the self-check at the bottom of this file.

const DIGITS = 6;
const STEP_SECONDS = 30;
// Accept the neighbouring steps so a device clock off by up to 30s still works.
const WINDOW = 1;

const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[=\s]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid base32 character in TOTP secret');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** 20 random bytes — the HMAC-SHA1 block size — base32 for authenticator apps. */
function generateSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function codeAt(secret, counter) {
  const buf = Buffer.alloc(8);
  // The counter is a 64-bit big-endian integer. It stays far inside 2^53 for
  // any real date, so splitting it across two 32-bit writes is exact.
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter % 0x100000000, 4);

  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buf).digest();

  // Dynamic truncation (RFC 4226 §5.4): the low nibble of the last byte picks
  // the offset of the 4 bytes that become the code.
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary = ((hmac[offset] & 0x7f) << 24)
    | ((hmac[offset + 1] & 0xff) << 16)
    | ((hmac[offset + 2] & 0xff) << 8)
    | (hmac[offset + 3] & 0xff);

  return String(binary % 10 ** DIGITS).padStart(DIGITS, '0');
}

/** The code for a given moment. Used by the self-check, not by the auth path. */
function generate(secret, now = Date.now()) {
  return codeAt(secret, Math.floor(now / 1000 / STEP_SECONDS));
}

/**
 * Compare a submitted code against the accepted window.
 *
 * Returns false rather than throwing on a malformed secret or token, so a bad
 * input is indistinguishable from a wrong code.
 */
function verify({ token, secret, now = Date.now() }) {
  const supplied = String(token == null ? '' : token).trim();
  if (!secret || !new RegExp(`^\\d{${DIGITS}}$`).test(supplied)) return false;

  const suppliedBuf = Buffer.from(supplied);
  const counter = Math.floor(now / 1000 / STEP_SECONDS);

  let ok = false;
  for (let drift = -WINDOW; drift <= WINDOW; drift += 1) {
    let candidate;
    try {
      candidate = Buffer.from(codeAt(secret, counter + drift));
    } catch {
      return false;   // malformed secret — no window will match
    }
    // No early break: every step is compared so the timing cannot reveal
    // which one matched.
    if (candidate.length === suppliedBuf.length && crypto.timingSafeEqual(candidate, suppliedBuf)) {
      ok = true;
    }
  }
  return ok;
}

/** The otpauth:// URI an authenticator app scans. */
function generateURI({ secret, label, issuer }) {
  const account = encodeURIComponent(label || 'account');
  const iss = encodeURIComponent(issuer || 'App');
  // The issuer is repeated in the path and the query: apps disagree on which
  // one they read.
  return `otpauth://totp/${iss}:${account}`
    + `?secret=${secret}&issuer=${iss}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`;
}

const TOTP = { generateSecret, generate, verify, generateURI };

module.exports = { TOTP, STEP_SECONDS, DIGITS };

// --------------------------------------------------------------- self-check
// node utils/totp.js   — asserts against the RFC 6238 Appendix B vectors.
if (require.main === module) {
  const assert = require('assert');

  // ASCII "12345678901234567890", the RFC's SHA1 seed, in base32.
  const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890', 'ascii'));
  assert.strictEqual(RFC_SECRET, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 'base32 encode');
  assert.strictEqual(base32Decode(RFC_SECRET).toString('ascii'), '12345678901234567890', 'base32 round-trip');

  // Appendix B, SHA1 column, truncated to the low 6 digits.
  for (const [unixSeconds, expected] of [
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ]) {
    assert.strictEqual(generate(RFC_SECRET, unixSeconds * 1000), expected, `vector at t=${unixSeconds}`);
  }

  // The window accepts one step either side and nothing beyond it.
  const t = 1111111111 * 1000;
  assert.strictEqual(verify({ token: '050471', secret: RFC_SECRET, now: t }), true, 'current step');
  assert.strictEqual(verify({ token: '050471', secret: RFC_SECRET, now: t + STEP_SECONDS * 1000 }), true, 'one step late');
  assert.strictEqual(verify({ token: '050471', secret: RFC_SECRET, now: t - STEP_SECONDS * 1000 }), true, 'one step early');
  assert.strictEqual(verify({ token: '050471', secret: RFC_SECRET, now: t + 3 * STEP_SECONDS * 1000 }), false, 'outside window');

  // Malformed input is rejected, never thrown.
  for (const bad of [null, undefined, '', '12345', '1234567', 'abcdef', '05047 1']) {
    assert.strictEqual(verify({ token: bad, secret: RFC_SECRET, now: t }), false, `rejects ${JSON.stringify(bad)}`);
  }
  assert.strictEqual(verify({ token: '050471', secret: 'not!base32', now: t }), false, 'rejects bad secret');
  assert.strictEqual(verify({ token: '050471', secret: '', now: t }), false, 'rejects empty secret');

  // A fresh secret round-trips through its own verify.
  const fresh = generateSecret();
  assert.strictEqual(fresh.length, 32, 'secret is 32 base32 chars (20 bytes)');
  assert.strictEqual(verify({ token: generate(fresh), secret: fresh }), true, 'fresh secret verifies');

  // The URI carries the secret an app needs to enrol.
  const uri = generateURI({ secret: fresh, label: 'a@b.com', issuer: 'InvestAI Real Estate' });
  assert.ok(uri.startsWith('otpauth://totp/'), 'URI scheme');
  assert.ok(uri.includes(`secret=${fresh}`), 'URI carries secret');
  assert.ok(uri.includes('a%40b.com'), 'URI escapes the label');

  console.log('totp.js: all checks passed');
}
