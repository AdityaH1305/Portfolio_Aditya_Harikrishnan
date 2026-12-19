/* ══════════════════════════════════════════════════════
   PROJECTS, streamed out of the atlas and set in type

   The entrance's cubes flew into a letter and dissolved into
   the atlas at the hero. This is the other end of that idea:
   at `#work` the atlas's core sends a single stream of blocks
   back out, they build the section's title left to right, and
   the blocks sharpen into the real heading.

   ── WHAT IT REPLACED, AND WHY ──
   The first version was a scrubbed swarm: 80 blocks from nine
   atlas points at once, spelling an 8-bit PROJECTS, then
   falling back as the reader scrolled on. Four things were
   wrong with it and only one was tuning.

   It was SCROLL-DRIVEN, so its speed was the reader's. The
   build took 491px of scroll at 1440x900 and moved blocks up
   to 4x as far as the page moved, so one flick finished it.
   Two rounds of retuning the span and the curve could not fix
   that, because the rate was never the code's to set.

   It had NO ORDER. Blocks were dealt round-robin across nine
   sources, so almost every letter drew from every point and
   all the paths crossed. It read as confetti, over the text
   of the section above.

   It ended on a DIM PIXEL FACE that matched nothing else on
   the site, at 0.32 mean ink alpha. And its exit began when
   the word was already under the top edge, so nobody saw it.

   ── So: a clock, one source, one path, reading order ──
   Every function here takes `ms`. Nothing takes scroll. The
   heading's live position is an input, because the page can
   move underneath the flight, but the pace is fixed.

   ── Same split as the rest of the repo ──
   The rules are arithmetic and provable in node; the `.tsx`
   holds a canvas, a ticker and an observer.
   ══════════════════════════════════════════════════════ */

import { CORE_POSITIONS, type BreakpointMode } from "../LivingArchitecture/config.ts";

export interface Vec2 {
    readonly x: number;
    readonly y: number;
}

/* ── The score, in milliseconds ────────────────────────── */

/** The core pulses before anything leaves it, so the eye is already there. */
export const LEAD = 320;

/** First letter's departure to last letter's. */
export const SPREAD = 950;

/** How long one block is in the air. */
export const FLIGHT = 950;

/** Blocks in the same column do not land on the same frame: a column arriving
    as one reads as a bar sliding in. */
export const JITTER = 90;

/** Landed, locked and bright, before the type starts to come through. */
export const HOLD = 140;

/** How long a block takes to fade once the type under it is solid. */
export const DISSOLVE = 280;

/** Width of the soft edge on the type's reveal, as a fraction of the word. */
export const FEATHER = 0.16;

/** How long a landed block stays brighter than the type it becomes. */
export const FLASH = 300;

/** Length of the pulse on the core. */
export const PULSE = 640;

const FEATHER_MS = FEATHER * SPREAD;

/** The frame after which nothing here draws anything. */
export const TOTAL =
    LEAD + SPREAD + JITTER + FLIGHT + HOLD + FEATHER_MS + DISSOLVE;

/** The frame the whole word is down and has been for a beat. From here it has
    been SEEN, and the page is the reader's again. */
export const FORMED = LEAD + SPREAD + JITTER + FLIGHT + HOLD;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/* ── Where on the screen it happens ──────────────────────

   A clock fixed the pace and opened a different hole: the build takes two and
   a half seconds, and a 1500px flick used to carry the heading off the top of
   the screen in about a quarter of one. So until the word has formed, the
   heading is as far as a flick can go. `lib/lenis.ts` does the holding; these
   say where. All are the heading's top, as a fraction of viewport height. */

/**
 * The line it has to cross to start.
 *
 * NOT a matter of taste. The section above ends in cards that reach across
 * under the atlas's core, and the stream leaves that core. By the time the
 * heading's top is here the last line of card text has scrolled clear of the
 * core's height, so nothing is drawn over anyone's reading.
 */
export const CUE = 0.58;

/** Where a flick from anywhere above comes to rest. Well past `CUE`, so the
    title is already building as the page settles. */
export const REST_FROM = 0.36;

/** Where continued scrolling may have carried it by the time it has formed. */
export const REST_TO = 0.14;

/**
 * The highest the heading may be pushed at `ms`.
 *
 * IT MOVES, and that is the difference between a pause and a jam. A fixed stop
 * makes the wheel go dead for two seconds, which reads as a broken page. This
 * gives way steadily, so anyone still scrolling sees the page still answering.
 */
export function restAt(ms: number): number {
    return REST_FROM + (REST_TO - REST_FROM) * clamp01(ms / FORMED);
}

/**
 * The curve the blocks travel on: smoothstep, NOT the cubic `easeInOut` the
 * rest of the site uses.
 *
 * PEAK SPEED IS WHAT READS AS A SNAP, not distance. A cubic ease-in-out
 * reaches a slope of 3x its own average at the midpoint; smoothstep peaks at
 * 1.5x, so the fastest instant is half what it would be for the same travel.
 * `word.test.ts` asserts the ratio, and `lib/scroll.ts` holds a deliberate
 * copy of these three lines (see the note there before "cleaning it up").
 */
export function settle(t: number): number {
    const c = clamp01(t);
    return c * c * (3 - 2 * c);
}

/* ── The letters, read off the real heading ────────────── */

export interface Cell {
    /** Top-left corner, in CSS pixels from the heading box's own corner. */
    readonly x: number;
    readonly y: number;
    /** When this block leaves the core, in ms from the start. */
    readonly departs: number;
}

/** Block size for a heading set at `fontPx`.
 *
 * A whole number of pixels, so a landed block has hard edges. The fraction is
 * a little under Space Grotesk's stem at weight 400: much larger and the bowl
 * of the `e` closes up, much smaller and they stop reading as blocks. */
export function cellSizeFor(fontPx: number): number {
    return Math.max(3, Math.round(fontPx * 0.054));
}

/** Share of a cell that has to be ink for it to become a block. */
export const COVERAGE = 0.42;

/**
 * The blocks that spell whatever has been drawn into `alpha`.
 *
 * THE ART IS THE HEADING ITSELF. The old version carried a hand-drawn 3x5
 * face; this reads the letterforms from the type the blocks are about to
 * become, so the two cannot disagree about shape, size or position.
 *
 * `offset` is where the bitmap's corner sits relative to the heading's.
 */
export function cellsFromMask(
    alpha: ArrayLike<number>,
    width: number,
    height: number,
    cell: number,
    offset: Vec2 = { x: 0, y: 0 },
): Cell[] {
    const at: Vec2[] = [];
    let lo = Infinity;
    let hi = -Infinity;

    for (let y = 0; y + cell <= height; y += cell) {
        for (let x = 0; x + cell <= width; x += cell) {
            let ink = 0;
            for (let j = 0; j < cell; j++) {
                for (let i = 0; i < cell; i++) ink += alpha[(y + j) * width + x + i];
            }
            if (ink / (255 * cell * cell) < COVERAGE) continue;
            at.push({ x: x + offset.x, y: y + offset.y });
            lo = Math.min(lo, x + offset.x);
            hi = Math.max(hi, x + offset.x);
        }
    }

    const span = Math.max(1, hi - lo);
    return at.map((p, i) => ({
        ...p,
        departs: departureOf((p.x - lo) / span, i),
    }));
}

/**
 * When a block leaves, from how far along the word it belongs (0…1).
 *
 * Reading order, and that is what makes it a title being written rather than
 * one that appears. The jitter is a fixed scatter over the index, not
 * `Math.random`, so a replay is the same animation.
 */
export function departureOf(along: number, i: number): number {
    return LEAD + clamp01(along) * SPREAD + (((i * 37) % 11) / 10) * JITTER;
}

/* ── The path ──────────────────────────────────────────── */

/** The atlas's core in viewport pixels, read from the atlas's own config so
    the stream cannot leave a point the diagram has stopped drawing. */
export function coreAt(w: number, h: number, mode: BreakpointMode): Vec2 {
    const core = CORE_POSITIONS[mode];
    return { x: core.x * w, y: core.y * h };
}

/** How small a block is as it leaves the core, against its landed size. */
const SEED = 0.5;

/** Share of the journey spent growing. Short on purpose: grown evenly over the
    whole flight the stream is two-pixel specks for most of its length and
    reads as dust. Full size this early, it reads as blocks on their way. */
const GROW = 0.25;

/** The gap that keeps landed neighbours reading as separate blocks. */
const GUTTER = 0.7;

/** How long a departing block takes to come up to full strength. */
const FADE_IN = 260;

/** Scratch for one block. Written by `blockAt`, read before the next call. */
export interface Block {
    /** Top-left corner, viewport pixels. */
    x: number;
    y: number;
    size: number;
    alpha: number;
    /** 0…1 along the flight, eased. 1 is landed. */
    travel: number;
    /** 1 on the frame it locks, 0 once it has settled to the type's colour. */
    flash: number;
}

export const newBlock = (): Block => ({
    x: 0,
    y: 0,
    size: 0,
    alpha: 0,
    travel: 0,
    flash: 0,
});

/**
 * One block at `ms`, with the heading's corner currently at `box`.
 *
 * Returns false when there is nothing to draw: not left yet, or already
 * dissolved into the type.
 *
 * ── ONE ROAD, AND WHERE IT RUNS ──
 * A cubic Bezier from the core to the block's own cell. The first handle drops
 * almost straight to the title's height and the second comes in level from
 * the right, so the blocks share a road and only fan out over the last stretch.
 * A Bezier stays inside the hull of its four points, and all four lie between
 * the core's height and the title's. That is what keeps the stream below the
 * cards of the section above and off the paragraph beneath: it is a property
 * of the handles, not of a tuned value, and `word.test.ts` pins it.
 *
 * `box` is live because the page can scroll mid-flight. At `travel === 1` the
 * block is EXACTLY on its cell wherever the heading has got to.
 */
export function blockAt(
    out: Block,
    c: Cell,
    ms: number,
    core: Vec2,
    box: Vec2,
    cell: number,
    w: number,
): boolean {
    const t = ms - c.departs;
    if (t <= 0) return false;

    const landed = t - FLIGHT;
    const fade = (landed - HOLD - FEATHER_MS) / DISSOLVE;
    if (fade >= 1) return false;

    const e = settle(t / FLIGHT);
    const size = (cell - GUTTER) * (SEED + (1 - SEED) * settle(e / GROW));

    const tx = box.x + c.x;
    const ty = box.y + c.y;
    const a = 1 - e;
    const k0 = a * a * a;
    const k1 = 3 * a * a * e;
    const k2 = 3 * a * e * e;
    const k3 = e * e * e;

    const inset = (cell - size) / 2;
    out.x = k0 * core.x + k1 * (core.x - w * 0.035) + k2 * (tx + w * 0.2) + k3 * tx + inset;
    out.y = k0 * core.y + (k1 + k2 + k3) * ty + inset;
    out.size = size;
    out.alpha = (0.2 + 0.8 * clamp01(t / FADE_IN)) * (1 - clamp01(fade));
    out.travel = e;
    out.flash = landed > 0 ? 1 - clamp01(landed / FLASH) : 0;
    return true;
}

/**
 * How far along the word the real type is SOLID at `ms`, 0…1 and beyond.
 *
 * The soft edge runs `FEATHER` ahead of this. It follows the blocks at the
 * same rate they land, `HOLD` behind the last of each column, and a block only
 * starts to fade once this has passed it. So the word is never thinner in the
 * middle of the handover than on either side of it.
 */
export function typeFront(ms: number): number {
    return (ms - LEAD - FLIGHT - JITTER - HOLD - FEATHER_MS) / SPREAD;
}

/** The core's pulse: 0…1 outward, or null when it is over. */
export function pulseAt(ms: number): { reach: number; alpha: number } | null {
    const p = ms / PULSE;
    if (p < 0 || p >= 1) return null;
    return { reach: settle(p), alpha: 1 - p };
}
