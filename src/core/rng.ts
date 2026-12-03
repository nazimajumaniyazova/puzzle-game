/** A seeded source of random numbers. The core never touches `Math.random`. */
export interface Rng {
  /** The next number in [0, 1). Each call advances the sequence. */
  next(): number;
}

/**
 * Hashes a string into four 32-bit words (cyrb128). Nearby seeds such as "day-1" and "day-2"
 * produce unrelated states, which a plain character sum would not.
 */
function hash128(text: string): readonly [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ code, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ code, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ code, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ code, 2716044179);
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

/** The first outputs of sfc32 still resemble the seed; skipping them mixes the state. */
const WARM_UP = 15;

/**
 * Creates a deterministic generator (sfc32, a small fast counter-based PRNG) from a seed. Number
 * seeds are used in their string form, so `createRng(42)` and `createRng('42')` agree.
 *
 * Changing this algorithm changes every seeded board (such as the daily puzzle), so it needs a
 * new ADR (see ADR-0002).
 */
export function createRng(seed: string | number): Rng {
  let [a, b, c, d] = hash128(String(seed));
  const next = (): number => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 2 ** 32;
  };
  for (let i = 0; i < WARM_UP; i++) next();
  return { next };
}
