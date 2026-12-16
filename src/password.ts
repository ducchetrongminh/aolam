// Password hashing and validation using Web Crypto (PBKDF2-SHA-256).
// Zero external dependencies; works identically on Cloudflare Workers (workerd cap: 100,000 iters) and Node.

const SCHEME = "pbkdf2_sha256";
const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
export const EMAIL_MAX = 254;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Fixed dummy hash used when an email is not found so login timing stays uniform.
const DUMMY_HASH = `${SCHEME}$${ITERATIONS}$${"0".repeat(SALT_BYTES * 2)}$${"0".repeat(HASH_BYTES * 2)}`;

const toHex = (bytes: Uint8Array) =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

function fromHex(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

/** Normalize and validate an email address; returns the lowercased email or an error message. */
export function checkEmail(raw: string): { ok: true; email: string } | { ok: false; error: string } {
  const email = raw.trim().toLowerCase();
  if (!email) return { ok: false, error: "Hãy nhập email." };
  if (email.length > EMAIL_MAX || !EMAIL_RE.test(email))
    return { ok: false, error: "Email chưa đúng định dạng." };
  return { ok: true, email };
}

/** Validate a new password; allows passphrases and pasted values without arbitrary character rules. */
export function checkNewPassword(password: string): string | undefined {
  if (!password) return "Hãy nhập mật khẩu.";
  if (password.length < PASSWORD_MIN) return `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`;
  if (password.length > PASSWORD_MAX) return `Mật khẩu tối đa ${PASSWORD_MAX} ký tự.`;
  return undefined;
}

/** Hash a password with a fresh 128-bit random salt. */
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(new ArrayBuffer(SALT_BYTES));
  crypto.getRandomValues(salt);
  const derived = await derive(password, salt, ITERATIONS);
  return `${SCHEME}$${ITERATIONS}$${toHex(salt)}$${toHex(derived)}`;
}

/** Verify a password against a stored hash (or run a dummy check if `stored` is null). */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const target = stored ?? DUMMY_HASH;
  const parts = target.split("$");
  if (parts.length !== 4 || parts[0] !== SCHEME) return false;
  const iters = Number(parts[1]);
  const saltRaw = fromHex(parts[2] ?? "");
  const expected = fromHex(parts[3] ?? "");
  if (
    !Number.isInteger(iters) ||
    iters < 10_000 ||
    iters > 100_000 ||
    !saltRaw ||
    !expected ||
    expected.length !== HASH_BYTES
  )
    return false;
  const salt = new Uint8Array(new ArrayBuffer(saltRaw.length));
  salt.set(saltRaw);
  const actual = await derive(password, salt, iters);
  const match = timingSafeEqual(actual, expected);
  return stored !== null && match;
}
