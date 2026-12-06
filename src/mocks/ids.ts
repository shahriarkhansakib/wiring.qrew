/**
 * TEMPORARY BRIDGE between the prototype's legacy ids (`ten_sst`, `off_ctg_port`, ...) and the
 * UUIDv7 ids qrew1's contracts require. This is the ONLY module that converts ids; nothing
 * else may derive, parse or map them. It is deleted once the seed data and routes move to
 * UUIDv7 (see "ID bridge" in src/mocks/AGENTS.md for the follow-up issue).
 *
 * - legacy → UUID: deterministic (a 128-bit hash of the legacy id with the UUIDv7 version and
 *   variant bits set), so the same legacy id gives the same UUID on every load and in every tab.
 * - UUID → legacy: looked up among the legacy ids the caller knows (for example every tenant
 *   id in DataStore), because a hash cannot be reversed.
 * - A legacy id that already is a UUIDv7 passes through unchanged both ways.
 *
 * Pure: no DataStore, MSW or React import, so the old-store bridge in features may use it.
 */

const UUID_V7_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const HASH_NAMESPACE = "qrew-legacy-id:";

/** cyrb128: a fast, well-mixed, non-cryptographic 128-bit string hash. */
function hash128(input: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < input.length; i += 1) {
    const k = input.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

function hex32(value: number): string {
  return value.toString(16).padStart(8, "0");
}

export function isUuidV7(value: string): boolean {
  return UUID_V7_PATTERN.test(value);
}

/** Stable UUIDv7 for a legacy id. */
export function legacyIdToUuid(legacyId: string): string {
  if (isUuidV7(legacyId)) return legacyId.toLowerCase();

  const [a, b, c, d] = hash128(`${HASH_NAMESPACE}${legacyId}`);
  // Version 7 in the high nibble of byte 6; RFC 9562 variant (10xx) in byte 8.
  const versioned = ((b & 0xffff0fff) | 0x00007000) >>> 0;
  const variant = ((c & 0x3fffffff) | 0x80000000) >>> 0;
  const hex = `${hex32(a)}${hex32(versioned)}${hex32(variant)}${hex32(d)}`;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The legacy id among `knownLegacyIds` whose UUID is `uuid`, or null when none matches. */
export function uuidToLegacyId(uuid: string, knownLegacyIds: Iterable<string>): string | null {
  if (!isUuidV7(uuid)) return null;
  const needle = uuid.toLowerCase();
  for (const legacyId of knownLegacyIds) {
    if (legacyIdToUuid(legacyId) === needle) return legacyId;
  }
  return null;
}
