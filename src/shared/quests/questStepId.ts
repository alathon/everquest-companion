// shared/quests/questStepId.ts — a quest step's id, derived from the step itself. PURE.
//
// The id is the first 8 hex digits of the SHA-1 of the step's part and text, folded to lower-case
// letters, digits and single spaces; a step whose part and text repeat one above it in the same
// quest gets `-2`, `-3`, in page order. So an id survives a reorder of the page and an edit to any
// other line, and changes when its own line is reworded. Stored progress is keyed by it (with the
// quest's `pageId`).
//
// questDetails.json does not store an id this rule gives (plan D19): the loader derives it here,
// with the function the builder hashes with. A step that carries an `id` in the file keeps it: the
// builder left it there because the stored text cannot give it (a line cut short is hashed whole;
// a review override may name its own).
//
// The hash is SHA-1 written out, not `node:crypto`: the renderer loads this file. The folded text
// holds only `a-z`, `0-9`, space and newline, so one char is one byte and no encoder is needed.

const rotl = (n: number, bits: number): number => (n << bits) | (n >>> (32 - bits))

/** The message as big-endian 32-bit words, padded as SHA-1 asks: a 1 bit, zeros, the bit length. */
function words(ascii: string): number[] {
  const out = new Array<number>((((ascii.length + 8) >> 6) + 1) * 16).fill(0)
  for (let i = 0; i < ascii.length; i++) out[i >> 2] |= (ascii.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8)
  out[ascii.length >> 2] |= 0x80 << (24 - (ascii.length % 4) * 8)
  out[out.length - 1] = ascii.length * 8
  return out
}

/** One round's mixing function and constant. */
function round(t: number, b: number, c: number, d: number): number {
  if (t < 20) return ((b & c) | (~b & d)) + 0x5a827999
  if (t < 40) return (b ^ c ^ d) + 0x6ed9eba1
  if (t < 60) return ((b & c) | (b & d) | (c & d)) + 0x8f1bbcdc
  return (b ^ c ^ d) + 0xca62c1d6
}

function block(h: number[], w: number[]): void {
  for (let t = 16; t < 80; t++) w[t] = rotl(w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16], 1)
  let [a, b, c, d, e] = h
  for (let t = 0; t < 80; t++) {
    const next = (rotl(a, 5) + round(t, b, c, d) + e + w[t]) | 0
    e = d
    d = c
    c = rotl(b, 30)
    b = a
    a = next
  }
  const sum = [a, b, c, d, e]
  for (let i = 0; i < 5; i++) h[i] = (h[i] + sum[i]) | 0
}

/** SHA-1 of a string of one-byte chars, as 40 hex digits. */
export function sha1Hex(ascii: string): string {
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  const all = words(ascii)
  for (let at = 0; at < all.length; at += 16) block(h, all.slice(at, at + 16))
  return h.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('')
}

/** What the id is the hash of: part and text as lower-case letters, digits and single spaces. */
export function stepIdText(part: string | undefined, text: string): string {
  return `${part ?? ''}\n${text}`
    .toLowerCase()
    .replace(/[^a-z0-9\n]+/g, ' ')
    .trim()
}

/** A step's id before the repeat rule: 8 hex digits. */
export function stepId(part: string | undefined, text: string): string {
  return sha1Hex(stepIdText(part, text)).slice(0, 8)
}

/**
 * The ids of one quest's steps, in step order: the hash, and `-2`, `-3` for a part and text seen
 * before. A step that already carries an id keeps it; the count of repeats runs over every step
 * either way, so marking one step does not renumber another.
 */
export function stepIdsOf(steps: readonly { part?: string; text: string; id?: string }[]): string[] {
  const seen = new Map<string, number>()
  return steps.map((s) => {
    const id = stepId(s.part, s.text)
    const n = (seen.get(id) ?? 0) + 1
    seen.set(id, n)
    if (s.id !== undefined && s.id !== '') return s.id
    return n === 1 ? id : `${id}-${String(n)}`
  })
}
