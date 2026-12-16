/* ══════════════════════════════════════════════════════
   The ENTER label decoding

   The button's word arrives the way a signal does: every
   letter starts as noise, cycles through random characters,
   and locks onto the real one, left to right. It plays once
   as the button lands, again on every hover, and on keyboard
   focus — so the one control on the screen feels live rather
   than printed.

   ── Why this is its own module ──
   Same split as `arrival.ts` and `preload.ts`: the timing
   and the glyph choice are arithmetic node can check frame
   by frame, and `SignalGate.tsx` only writes the result into
   a span. A frame is a pure function of (word, elapsed,
   seed), so there is no per-frame state to get wrong and a
   paused ticker can always be finished by asking for the
   last frame.
   ══════════════════════════════════════════════════════ */

/** Noise the letters cycle through before they lock.
 *
 * ASCII only, and that is a constraint rather than taste: the label is set in
 * JetBrains Mono, so every one of these is exactly one cell wide and the word
 * never changes width while it decodes. A glyph the font lacks would fall back
 * to another family and make the button twitch. */
export const GLYPHS = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+/<=>?";

/** Before the first letter locks — a beat of pure noise so the decode reads. */
export const LOCK_START = 90;

/** Between one letter locking and the next. */
export const LOCK_STAGGER = 70;

/** How long one noise glyph is held. Changing every frame at 60fps or more
    reads as flicker; this reads as a readout cycling. */
export const CYCLE_MS = 45;

/** When letter `i` settles on its real character, in ms from the start. */
export function lockAt(i: number): number {
    return LOCK_START + i * LOCK_STAGGER;
}

/** When the whole word has settled. */
export function decodeEnds(length: number): number {
    return length > 0 ? lockAt(length - 1) : 0;
}

/** A small integer hash, so a frame is reproducible from its inputs. */
function mix(a: number, b: number, c: number): number {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return h >>> 0;
}

/**
 * The label `elapsed` ms into a decode of `word`.
 *
 * Always exactly `word.length` characters. A letter shows noise until
 * `lockAt(i)` and its real character from then on, so letters settle left to
 * right and never unsettle. Noise is never the letter it stands in for —
 * otherwise a position could look locked before it is, and the sweep would
 * read as out of order.
 *
 * `seed` varies the noise between runs, so two hovers do not play the same
 * sequence.
 */
export function decodeFrame(word: string, elapsed: number, seed: number): string {
    if (elapsed >= decodeEnds(word.length)) return word;

    const tick = Math.max(0, Math.floor(elapsed / CYCLE_MS));
    let out = "";
    for (let i = 0; i < word.length; i++) {
        const real = word[i];
        if (elapsed >= lockAt(i) || real === " ") {
            out += real;
            continue;
        }
        let g = GLYPHS[mix(i, tick, seed) % GLYPHS.length];
        if (g === real.toUpperCase()) {
            g = GLYPHS[(GLYPHS.indexOf(g) + 1) % GLYPHS.length];
        }
        out += g;
    }
    return out;
}
