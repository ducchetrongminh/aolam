// Refresh-token encryption (spec 013, ADR 0023): AES-256-GCM, random 12-byte nonce, additional
// data `unit:<id>:v<n>` so a row copied to another unit (or key version) does not decrypt.
const NONCE = 12;
const enc = new TextEncoder();

const aad = (unitId: number, keyVersion: number) => enc.encode(`unit:${unitId}:v${keyVersion}`);

async function importKey(keyB64: string | undefined): Promise<CryptoKey> {
  if (!keyB64) throw new Error("DRIVE_TOKEN_KEY is not set");
  const raw = Uint8Array.from(atob(keyB64), (c) => c.charCodeAt(0));
  if (raw.length !== 32) throw new Error("DRIVE_TOKEN_KEY must be 32 bytes");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** nonce (12 bytes) + ciphertext. */
export async function encryptToken(
  keyB64: string | undefined,
  unitId: number,
  keyVersion: number,
  plain: string,
): Promise<Uint8Array> {
  const key = await importKey(keyB64);
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, additionalData: aad(unitId, keyVersion) },
    key,
    enc.encode(plain),
  );
  const out = new Uint8Array(NONCE + ct.byteLength);
  out.set(nonce);
  out.set(new Uint8Array(ct), NONCE);
  return out;
}

/** Throws on a wrong key, unit, key version or tampered bytes. */
export async function decryptToken(
  keyB64: string | undefined,
  unitId: number,
  keyVersion: number,
  data: Uint8Array,
): Promise<string> {
  const key = await importKey(keyB64);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: data.slice(0, NONCE), additionalData: aad(unitId, keyVersion) },
    key,
    data.slice(NONCE),
  );
  return new TextDecoder().decode(plain);
}
