/* ══════════════════════════════════════════════════════
   The ENTER label decode — what has to be true

   Each case is a way the effect fails that nobody sees in
   review: a word that changes width while it decodes, a
   letter that looks settled before it is, or a decode that
   never quite lands on the real word.
   ══════════════════════════════════════════════════════ */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
    CYCLE_MS,
    GLYPHS,
    decodeEnds,
    decodeFrame,
    lockAt,
} from "./decode.ts";

const WORD = "Enter";
const SEEDS = [1, 7, 42, 99999, 2 ** 31 - 1];

test("the word is the same length on every frame", () => {
    /* JetBrains Mono gives every ASCII glyph one cell, so equal length is
       equal width: the button never twitches while the label decodes. */
    for (const seed of SEEDS) {
        for (let ms = 0; ms <= decodeEnds(WORD.length) + 100; ms += 5) {
            assert.equal(decodeFrame(WORD, ms, seed).length, WORD.length);
        }
    }
});

test("NOISE IS ONLY EVER A GLYPH FROM THE SET", () => {
    /* A character the font lacks falls back to another family and changes
       width — the exact twitch the fixed set exists to prevent. */
    for (const ch of GLYPHS) {
        assert.ok(ch.charCodeAt(0) < 128, `non-ASCII glyph ${ch}`);
    }
    for (const seed of SEEDS) {
        for (let ms = 0; ms < decodeEnds(WORD.length); ms += 5) {
            const frame = decodeFrame(WORD, ms, seed);
            for (let i = 0; i < WORD.length; i++) {
                if (ms < lockAt(i)) {
                    assert.ok(GLYPHS.includes(frame[i]), `"${frame[i]}" at ${ms}ms`);
                }
            }
        }
    }
});

test("LETTERS LOCK LEFT TO RIGHT AND NEVER UNLOCK", () => {
    for (let i = 1; i < WORD.length; i++) {
        assert.ok(lockAt(i) > lockAt(i - 1), `letter ${i} locks before ${i - 1}`);
    }
    for (const seed of SEEDS) {
        for (let i = 0; i < WORD.length; i++) {
            for (let ms = lockAt(i); ms <= decodeEnds(WORD.length) + 200; ms += 5) {
                assert.equal(
                    decodeFrame(WORD, ms, seed)[i],
                    WORD[i],
                    `letter ${i} unlocked at ${ms}ms`,
                );
            }
        }
    }
});

test("a letter never looks settled before it is", () => {
    /* If the noise could land on the real letter, a position would appear to
       lock early and the left-to-right sweep would read as out of order. */
    for (const seed of SEEDS) {
        for (let ms = 0; ms < decodeEnds(WORD.length); ms += 5) {
            const frame = decodeFrame(WORD, ms, seed);
            for (let i = 0; i < WORD.length; i++) {
                if (ms < lockAt(i)) {
                    assert.notEqual(
                        frame[i].toUpperCase(),
                        WORD[i].toUpperCase(),
                        `letter ${i} shows its own value at ${ms}ms (seed ${seed})`,
                    );
                }
            }
        }
    }
});

test("THE DECODE ALWAYS LANDS ON THE REAL WORD, exactly", () => {
    for (const seed of SEEDS) {
        assert.equal(decodeFrame(WORD, decodeEnds(WORD.length), seed), WORD);
        assert.equal(decodeFrame(WORD, 10_000, seed), WORD);
    }
});

test("the noise actually moves, and differs between runs", () => {
    /* A frozen scramble reads as a broken label, not a decode. */
    const a = decodeFrame(WORD, 0, 7);
    const b = decodeFrame(WORD, CYCLE_MS, 7);
    assert.notEqual(a, b, "noise did not change between cycles");
    assert.notEqual(decodeFrame(WORD, 0, 7), decodeFrame(WORD, 0, 8), "seed ignored");
    // Within one cycle the frame holds, so it reads as a readout, not flicker.
    assert.equal(decodeFrame(WORD, 1, 7), decodeFrame(WORD, CYCLE_MS - 1, 7));
});

test("it is quick — the whole word settles in under half a second", () => {
    /* Long enough to read as a decode, short enough that a hover never waits
       on it. Past ~500ms it starts to feel like the button is loading. */
    assert.ok(decodeEnds(WORD.length) <= 450, `${decodeEnds(WORD.length)}ms`);
    assert.ok(decodeEnds(WORD.length) >= 250, "too quick to read as a decode");
});
