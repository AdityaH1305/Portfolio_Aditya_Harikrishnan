/* ══════════════════════════════════════════════════════
   PROJECTS — what has to be true

   The complaints that produced this version were about pace,
   order and where the blocks go. Each is a property of the
   arithmetic, so each is asserted here rather than judged.
   ══════════════════════════════════════════════════════ */

import { test } from "node:test";
import assert from "node:assert/strict";

import { forwardRoom } from "../../lib/lenis.ts";
import { SCROLL_DURATION, SCROLL_EASING } from "../../lib/scroll.ts";
import {
    CUE,
    DISSOLVE,
    FEATHER,
    FLIGHT,
    FORMED,
    HOLD,
    JITTER,
    LEAD,
    REST_FROM,
    REST_TO,
    SPREAD,
    TOTAL,
    blockAt,
    cellSizeFor,
    cellsFromMask,
    coreAt,
    departureOf,
    newBlock,
    pulseAt,
    restAt,
    settle,
    typeFront,
    type Cell,
    type Vec2,
} from "./word.ts";

const VIEWPORTS = [
    { w: 1440, h: 900 },
    { w: 1280, h: 720 },
    { w: 1024, h: 768 },
    { w: 1920, h: 1080 },
];
const CELL = 4;
const WORD_W = 290;

/** A solid strip the width of the word: every column, several rows. */
const STRIP: Cell[] = (() => {
    const w = WORD_W;
    const h = 60;
    return cellsFromMask(new Uint8ClampedArray(w * h).fill(255), w, h, CELL);
})();

/** Where the heading sits: left column, from mid-screen to nearly the top. */
const boxes = (w: number, h: number): Vec2[] =>
    [0.58, 0.45, 0.3, 0.1].map((f) => ({ x: w * 0.141, y: h * f }));

/* ══ The letters ═════════════════════════════════════ */

test("blocks come from the ink and nowhere else", () => {
    // An L: a full left column and a full bottom row of a 6x5 cell grid.
    const cols = 6;
    const rows = 5;
    const w = cols * CELL;
    const h = rows * CELL;
    const a = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (x < CELL || y >= h - CELL) a[y * w + x] = 255;
        }
    }
    const cells = cellsFromMask(a, w, h, CELL, { x: -8, y: 3 });
    assert.equal(cells.length, rows + cols - 1);
    for (const c of cells) {
        const gx = (c.x + 8) / CELL;
        const gy = (c.y - 3) / CELL;
        assert.ok(gx === 0 || gy === rows - 1, `stray block at ${gx},${gy}`);
    }
});

test("no ink is no blocks, not a crash", () => {
    assert.deepEqual(cellsFromMask(new Uint8ClampedArray(400), 20, 20, CELL), []);
});

test("blocks are whole pixels, and never vanishingly small", () => {
    for (const px of [28, 38, 50, 63.5, 76]) {
        const c = cellSizeFor(px);
        assert.equal(c, Math.round(c));
        assert.ok(c >= 3 && c <= 5, `${c}px at ${px}px type`);
    }
});

/* ══ Order ═══════════════════════════════════════════ */

test("THE WORD IS WRITTEN LEFT TO RIGHT", () => {
    for (const a of STRIP) {
        for (const b of STRIP) {
            // Jitter may swap near neighbours. A letter apart, never.
            if (b.x - a.x < WORD_W / 8) continue;
            assert.ok(b.departs > a.departs, `x=${b.x} left before x=${a.x}`);
        }
    }
});

test("a column never lands as one bar, and nobody strays outside the score", () => {
    const columns = new Map<number, Set<number>>();
    for (const c of STRIP) {
        if (!columns.has(c.x)) columns.set(c.x, new Set());
        columns.get(c.x)!.add(c.departs);
    }
    for (const [x, times] of columns) {
        assert.ok(times.size > 3, `column x=${x} leaves in ${times.size} steps`);
    }
    for (let i = 0; i < 50; i++) {
        assert.ok(departureOf(0, i) >= LEAD);
        assert.ok(departureOf(1, i) <= LEAD + SPREAD + JITTER);
    }
});

/* ══ The flight ══════════════════════════════════════ */

test("EVERY BLOCK LANDS EXACTLY ON ITS CELL, wherever the page has got to", () => {
    const out = newBlock();
    for (const { w, h } of VIEWPORTS) {
        const core = coreAt(w, h, "desktop");
        for (const box of boxes(w, h)) {
            for (const c of STRIP) {
                assert.ok(blockAt(out, c, c.departs + FLIGHT, core, box, CELL, w));
                const inset = (CELL - out.size) / 2;
                assert.ok(Math.abs(out.x - inset - (box.x + c.x)) < 1e-6);
                assert.ok(Math.abs(out.y - inset - (box.y + c.y)) < 1e-6);
                assert.equal(out.travel, 1);
                assert.equal(out.alpha, 1);
            }
        }
    }
});

test("every block leaves from the core, small and faint", () => {
    const out = newBlock();
    const { w, h } = VIEWPORTS[0];
    const core = coreAt(w, h, "desktop");
    for (const c of STRIP) {
        assert.ok(blockAt(out, c, c.departs + 1, core, boxes(w, h)[0], CELL, w));
        assert.ok(Math.hypot(out.x - core.x, out.y - core.y) < 4);
        assert.ok(out.size < CELL * 0.6);
        assert.ok(out.alpha < 0.25);
    }
});

test("the stream is blocks for most of its length, not specks", () => {
    const out = newBlock();
    const { w, h } = VIEWPORTS[0];
    const core = coreAt(w, h, "desktop");
    const c = STRIP[0];
    blockAt(out, c, c.departs + FLIGHT, core, boxes(w, h)[0], CELL, w);
    const landed = out.size;
    for (let t = FLIGHT * 0.35; t <= FLIGHT; t += 20) {
        blockAt(out, c, c.departs + t, core, boxes(w, h)[0], CELL, w);
        assert.ok(out.size > landed * 0.95, `${out.size.toFixed(2)}px at ${t}ms`);
    }
});

test("THE STREAM STAYS BETWEEN THE ATLAS AND THE TITLE", () => {
    /* The old swarm crossed the cards of the section above. Nothing may rise
       over whichever of the core and the cell is higher, or drop under
       whichever is lower, which is where the lead paragraph starts. */
    const out = newBlock();
    for (const { w, h } of VIEWPORTS) {
        const core = coreAt(w, h, "desktop");
        for (const box of boxes(w, h)) {
            for (const c of STRIP) {
                const top = Math.min(core.y, box.y + c.y);
                const bottom = Math.max(core.y, box.y + c.y) + CELL;
                for (let t = 1; t <= FLIGHT; t += 25) {
                    blockAt(out, c, c.departs + t, core, box, CELL, w);
                    assert.ok(out.y >= top - 1e-6, `rose to ${out.y}, limit ${top}`);
                    assert.ok(out.y + out.size <= bottom + 1e-6, `dropped to ${out.y}`);
                }
            }
        }
    }
});

test("ONE STREAM, NOT A SWARM", () => {
    /* Blocks for the first and last letter share the road out of the core. A
       third of the way along they are still within a few dozen pixels, though
       their targets are nearly 300px apart. */
    const out = newBlock();
    const { w, h } = VIEWPORTS[0];
    const core = coreAt(w, h, "desktop");
    const box = boxes(w, h)[0];
    const at = (c: Cell, t: number) => {
        blockAt(out, c, c.departs + t, core, box, CELL, w);
        return { x: out.x, y: out.y };
    };
    const first = STRIP[0];
    const last = STRIP[STRIP.length - 1];
    const a = at(first, FLIGHT * 0.33);
    const b = at(last, FLIGHT * 0.33);
    assert.ok(
        Math.hypot(a.x - b.x, a.y - b.y) < 70,
        `already ${Math.hypot(a.x - b.x, a.y - b.y).toFixed(0)}px apart`,
    );
});

test("NO PART OF THE FLIGHT IS A BURST", () => {
    /* Peak step over mean step, measured on screen rather than on the curve,
       because the Bezier has a speed profile of its own on top of `settle`. */
    const out = newBlock();
    for (const { w, h } of VIEWPORTS) {
        const core = coreAt(w, h, "desktop");
        for (const box of boxes(w, h)) {
            for (const c of [STRIP[0], STRIP[STRIP.length >> 1], STRIP[STRIP.length - 1]]) {
                let px = core.x;
                let py = core.y;
                let peak = 0;
                let total = 0;
                let n = 0;
                for (let t = 8; t <= FLIGHT; t += 8) {
                    blockAt(out, c, c.departs + t, core, box, CELL, w);
                    const d = Math.hypot(out.x - px, out.y - py);
                    peak = Math.max(peak, d);
                    total += d;
                    n++;
                    px = out.x;
                    py = out.y;
                }
                assert.ok(peak / (total / n) < 2.2, `${(peak / (total / n)).toFixed(2)}x`);
            }
        }
    }
});

test("the curve lands on both ends and is gentle between them", () => {
    assert.equal(settle(0), 0);
    assert.equal(settle(1), 1);
    assert.equal(settle(-3), 0);
    assert.equal(settle(4), 1);
    let peak = 0;
    for (let k = 1; k <= 400; k++) {
        peak = Math.max(peak, (settle(k / 400) - settle((k - 1) / 400)) * 400);
    }
    assert.ok(peak <= 1.6, `peaks at ${peak.toFixed(2)}x its average`);
});

/* ══ Blocks into type ════════════════════════════════ */

test("TYPE NEVER ARRIVES BEFORE ITS BLOCKS", () => {
    for (const c of STRIP) {
        const along = c.x / STRIP[STRIP.length - 1].x;
        const lands = c.departs + FLIGHT;
        // Even the faint leading edge of the reveal waits for the landing.
        assert.ok(
            typeFront(lands) + FEATHER <= along + 1e-9,
            `type showing at ${along.toFixed(2)} before its block landed`,
        );
    }
});

test("NO BLOCK FADES UNTIL THE TYPE UNDER IT IS SOLID", () => {
    /* Otherwise the word dips in the middle of the handover, which reads as a
       flicker travelling along it. */
    const out = newBlock();
    const { w, h } = VIEWPORTS[0];
    const core = coreAt(w, h, "desktop");
    const box = boxes(w, h)[0];
    const end = STRIP[STRIP.length - 1].x;
    for (const c of STRIP) {
        for (let ms = c.departs + FLIGHT; ms <= TOTAL; ms += 10) {
            const drawn = blockAt(out, c, ms, core, box, CELL, w);
            if (drawn && out.alpha >= 0.999) continue;
            /* The jitter is the slack: a block that landed early may begin up
               to JITTER before the front is exactly on it, while the feather
               there is already all but closed. */
            const solid = typeFront(ms) + JITTER / SPREAD;
            assert.ok(solid >= c.x / end - 1e-9, `dip at x=${c.x}, ${ms}ms`);
        }
    }
});

test("when it ends there are no blocks left and the type is whole", () => {
    const out = newBlock();
    const { w, h } = VIEWPORTS[0];
    const core = coreAt(w, h, "desktop");
    for (const c of STRIP) {
        assert.equal(blockAt(out, c, TOTAL, core, boxes(w, h)[0], CELL, w), false);
    }
    assert.ok(typeFront(TOTAL) >= 1);
    assert.equal(pulseAt(TOTAL), null);
});

/* ══ Pace ════════════════════════════════════════════ */

test("it is unhurried, but the reader is never kept waiting", () => {
    /* First letter down inside a second and a half, whole word down by two and
       a half, finished inside three. */
    const firstLands = LEAD + FLIGHT;
    const lastLands = LEAD + SPREAD + JITTER + FLIGHT;
    assert.ok(firstLands <= 1500, `first letter at ${firstLands}ms`);
    assert.ok(lastLands >= 1800 && lastLands <= 2500, `last letter at ${lastLands}ms`);
    assert.ok(TOTAL <= 3000, `${TOTAL}ms`);
    assert.ok(HOLD + DISSOLVE > 0);
});

/* ══ Scroll speed ════════════════════════════════════ */

/**
 * The page under a reader who flicks, frame by frame: Lenis's own rule (each
 * input moves a target, the page glides there on `SCROLL_EASING`) with the real
 * `forwardRoom` and `restAt` in front of it. Returns the heading's top on every
 * frame from its cue to the moment it has formed.
 */
function flick(opts: { from: number; delta: number; every: number; until: number; held: boolean }) {
    const vh = 900;
    const docTop = opts.from + vh;
    let y = 0;
    let start = 0;
    let target = 0;
    let t0 = 0;
    let cue = -1;
    const tops: number[] = [];
    for (let k = 0; k < 60 * 30; k++) {
        const now = (k * 1000) / 60;
        y = start + (target - start) * SCROLL_EASING(Math.min(1, (now - t0) / (SCROLL_DURATION * 1000)));
        const top = docTop - y;
        if (cue < 0 && top < vh * CUE) cue = now;
        const ms = cue < 0 ? 0 : now - cue;
        if (cue >= 0) tops.push(top / vh);
        if (ms >= FORMED) return { tops, y, formed: true };

        if (now <= opts.until && k % opts.every === 0) {
            const limit = opts.held ? docTop - vh * restAt(ms) : Infinity;
            const room = forwardRoom(opts.delta, target, limit);
            if (room > 0) {
                start = y;
                target += room;
                t0 = now;
            }
        }
    }
    return { tops, y, formed: false };
}

const FLICKS = [
    { name: "one hard flick from just above", from: 200, delta: 3000, every: 1, until: 0 },
    { name: "one enormous flick from the hero", from: 1400, delta: 20000, every: 1, until: 0 },
    { name: "spinning the wheel without stopping", from: 1400, delta: 400, every: 1, until: 1e9 },
    { name: "a brisk steady scroll", from: 600, delta: 120, every: 6, until: 1e9 },
];

test("THE WORD FORMS ON SCREEN AT ANY SCROLL SPEED", () => {
    for (const f of FLICKS) {
        const { tops, formed } = flick({ ...f, held: true });
        assert.ok(formed, `${f.name}: it never played`);
        const highest = Math.min(...tops);
        assert.ok(highest >= REST_TO - 0.01, `${f.name}: pushed to ${highest.toFixed(2)}vh`);
    }
});

test("and without the hold it did not, which is the bug", () => {
    for (const f of FLICKS.slice(0, 3)) {
        const { tops } = flick({ ...f, held: false });
        assert.ok(Math.min(...tops) < -0.1, `${f.name}: this no longer reproduces it`);
    }
});

test("THE PAGE NEVER GOES DEAD UNDER SOMEONE STILL SCROLLING", () => {
    /* A stop that does not give reads as a broken page. Under a wheel that
       never lets up, every quarter second of the hold has to show movement. */
    const { tops } = flick({ ...FLICKS[2], held: true });
    for (let i = 15; i < tops.length; i += 15) {
        assert.ok(tops[i] < tops[i - 15], `no movement at ${Math.round((i * 1000) / 60)}ms`);
    }
});

test("a flick always comes to rest past the cue, or it would wait forever", () => {
    assert.ok(REST_FROM < CUE - 0.1);
    assert.equal(restAt(0), REST_FROM);
    assert.equal(restAt(FORMED), REST_TO);
    assert.ok(FORMED < TOTAL);
});
