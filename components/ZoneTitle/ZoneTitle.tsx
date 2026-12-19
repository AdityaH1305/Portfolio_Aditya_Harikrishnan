"use client";

/* ══════════════════════════════════════════════════════
   PROJECTS — canvas, clock and cue

   The untestable half. `word.ts` owns every decision about
   motion; this owns a canvas, a ticker and an observer.

   The atlas's core sends out one stream of blocks, they
   build the section's title left to right, and the real
   heading comes through them. It closes the loop the
   entrance opened: the same material went INTO the diagram
   at the hero, and some of it comes back out here.

   ── It plays ONCE, on a clock, and then it is gone ──
   Scrolling to the section is the cue and nothing more. The
   pace is `word.ts`'s, so a flick and a slow drag see the
   same two and a half seconds. When it ends the canvas gives
   back its memory and the section is left with an ordinary
   <h2>: no scroll listener, no ticker, no layer.

   ── AND IT CANNOT BE SCROLLED PAST ──
   Until the word has formed, the heading is the furthest a
   wheel or the keyboard can take the page (`holdScroll`).
   Deliberate jumps are exempt: the nav rail, the palette, the
   End key, a dragged scrollbar. Nor can a finger's momentum
   be held on a large touch screen. All of those can carry
   the title away half built, so leaving before it has formed
   does not count: it waits, and plays the next time it is on
   screen.

   ── THE HEADING IS THE HEADING, START TO FINISH ──
   What the blocks turn into is the DOM text itself, revealed
   by a mask that travels behind them. There is no canvas copy
   of the word and so no swap to hide, and no chance of the
   two disagreeing by half a pixel.

   `data-title` on the heading is the whole contract with the
   stylesheet: `armed` hides it, `playing` masks it, absent is
   a normal heading. This file is the only thing that sets it,
   so if the chunk never arrives, the font fails or the reader
   has asked for less motion, the title is simply there.

   ── It does NOT hold `atlas:quiet`, deliberately ──
   The repo's rule is that two canvases never animate at once.
   This is a knowing exception: the blocks are supposed to be
   seen leaving a diagram that is moving. It is ~300 filled
   squares for under three seconds, once a visit.
   ══════════════════════════════════════════════════════ */

import { useEffect, useRef } from "react";
import { gsap } from "@/lib/motion";
import { onEntranceReady } from "@/lib/entrance";
import { holdScroll } from "@/lib/lenis";
import { deviceTier, dprCap } from "@/lib/deviceTier";
import { getBreakpointMode } from "../LivingArchitecture/config";
import {
    CUE,
    FEATHER,
    FORMED,
    TOTAL,
    blockAt,
    cellSizeFor,
    cellsFromMask,
    coreAt,
    newBlock,
    pulseAt,
    restAt,
    typeFront,
    type Cell,
} from "./word";

/** Match the zone's own gate: no canvas where the layout is not choreographed. */
const CHOREOGRAPHED =
    "(min-width: 1024px) and (prefers-reduced-motion: no-preference) and (scripting: enabled)";

/** How long the heading may sit past its cue without starting before the hold
    gives up. Nothing should ever reach this; a page that will not scroll is
    the one failure worth a belt as well as braces. */
const STUCK = 1000;

/** Transparent margin round the sampled text, for glyphs that overhang. */
const PAD = 8;

type RGB = readonly [number, number, number];
const WHITE: RGB = [255, 255, 255];

function rgbOf(css: string, fallback: RGB): RGB {
    const n = css.match(/[\d.]+/g)?.slice(0, 3).map(Number);
    return n?.length === 3 ? [n[0], n[1], n[2]] : fallback;
}

/** `steps + 1` colours from `a` to `b`, so a frame never builds a string. */
function ramp(a: RGB, b: RGB, steps = 16): string[] {
    return Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps;
        const m = a.map((v, k) => Math.round(v + (b[k] - v) * t));
        return `rgb(${m[0]},${m[1]},${m[2]})`;
    });
}

const fontOf = (el: HTMLElement): string => {
    const cs = getComputedStyle(el);
    return `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
};

interface Letters {
    readonly cells: Cell[];
    readonly cell: number;
    /** Ink edges, in pixels from the heading's left. The mask runs between them. */
    readonly left: number;
    readonly right: number;
}

/**
 * Read the heading's letterforms off the page as blocks.
 *
 * Each character is drawn where the BROWSER put it, measured with a Range,
 * rather than by handing the whole word to `fillText`. Kerning and the
 * heading's negative tracking are then right by construction. The shortcut for
 * that, `ctx.letterSpacing`, does not exist in every browser this site serves.
 */
function readLetters(el: HTMLElement): Letters | null {
    const node = Array.from(el.childNodes).find(
        (n): n is Text => n instanceof Text && n.data.trim() !== "",
    );
    const box = el.getBoundingClientRect();
    if (!node || box.width < 1) return null;

    const w = Math.ceil(box.width) + PAD * 2;
    const h = Math.ceil(box.height) + PAD * 2;
    const sheet = document.createElement("canvas");
    sheet.width = w;
    sheet.height = h;
    const ctx = sheet.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.font = fontOf(el);
    ctx.fillStyle = "#fff";

    const range = document.createRange();
    for (let i = 0; i < node.data.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        if (r.width === 0) continue;
        // A character's rect is its font's ascent + descent, so its top plus
        // the ascent is the baseline.
        const ascent = ctx.measureText(node.data[i]).fontBoundingBoxAscent;
        ctx.fillText(
            node.data[i],
            r.left - box.left + PAD,
            r.top - box.top + PAD + ascent,
        );
    }

    const px = ctx.getImageData(0, 0, w, h).data;
    const alpha = new Uint8ClampedArray(w * h);
    for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3];

    const cell = cellSizeFor(parseFloat(getComputedStyle(el).fontSize));
    const cells = cellsFromMask(alpha, w, h, cell, { x: -PAD, y: -PAD });
    if (cells.length === 0) return null;

    let left = Infinity;
    let right = -Infinity;
    for (const c of cells) {
        left = Math.min(left, c.x);
        right = Math.max(right, c.x + cell);
    }
    return { cells, cell, left, right };
}

export default function ZoneTitle() {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        const heading = document.querySelector<HTMLElement>("[data-zone-title]");
        const media = window.matchMedia(CHOREOGRAPHED);
        if (!canvas || !ctx || !heading || !media.matches) return;

        let over = false;
        let stopDrawing = () => {};
        let observer: IntersectionObserver | null = null;
        let stopWaiting = () => {};
        let letGo = () => {};
        /** When this play started, or 0 while it is waiting to. */
        let since = 0;
        let overdue = 0;

        /* The one way out, and every path ends here: played through, scrolled
           past, resized, motion turned off, unmounted. It hands back a normal
           heading and an empty canvas, and nothing can start after it. */
        const finish = () => {
            if (over) return;
            over = true;
            stopWaiting();
            letGo();
            observer?.disconnect();
            stopDrawing();
            media.removeEventListener("change", finish);
            delete heading.dataset.title;
            heading.style.removeProperty("--title-front");
            heading.style.removeProperty("--title-feather");
            delete canvas.dataset.on;
            canvas.width = 0;
            canvas.height = 0;
        };

        /** Start when the heading is on screen and past its cue. */
        const waitForCue = () => {
            heading.dataset.title = "armed";
            observer = new IntersectionObserver(
                ([entry]) => {
                    if (!entry.isIntersecting) return;
                    observer?.disconnect();
                    play();
                },
                { rootMargin: `0px 0px ${-(1 - CUE) * 100}% 0px` },
            );
            observer.observe(heading);
        };

        /** The furthest the reader may scroll right now. See `holdScroll`. */
        const ceiling = (): number | null => {
            const now = performance.now();
            const ms = since ? now - since : 0;
            if (ms >= FORMED) return null;

            const { top, bottom } = heading.getBoundingClientRect();
            const vh = window.innerHeight;
            if (!since) {
                // Already jumped past it: that is the reader's business.
                if (bottom < 0) return null;
                if (top < vh * CUE) {
                    overdue ||= now;
                    if (now - overdue > STUCK) finish();
                    if (over) return null;
                } else {
                    overdue = 0;
                }
            }
            return window.scrollY + top - vh * restAt(ms);
        };

        const play = () => {
            const letters = readLetters(heading);
            if (!letters) return finish();
            const { cells, cell, left, right } = letters;

            const w = window.innerWidth;
            const h = window.innerHeight;
            const dpr = Math.min(
                window.devicePixelRatio || 1,
                2,
                dprCap(deviceTier()),
            );
            canvas.dataset.on = "";
            canvas.width = Math.round(w * dpr);
            canvas.height = Math.round(h * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            /* Both ends of the colour come off the page: the travelling blue
               from the canvas's own `color`, the landed one from the heading
               it is about to become. */
            const blue = rgbOf(getComputedStyle(canvas).color, [92, 158, 202]);
            const ink = rgbOf(getComputedStyle(heading).color, [187, 225, 250]);
            const warm = ramp(blue, ink);
            const lock = ramp(ink, WHITE);
            const shade = (r: string[], t: number) =>
                r[Math.round(Math.min(1, Math.max(0, t)) * (r.length - 1))];

            const core = coreAt(w, h, getBreakpointMode(w));
            const span = right - left;
            const block = newBlock();
            const corner = { x: 0, y: 0 };
            const start = performance.now();
            since = start;

            /* What the last frame painted, so only that is wiped. `GlyphA`
               measured a full-viewport `clearRect` at 6.2ms on a DPR 2
               1080p screen against 0.66ms for the painted bounds. */
            let x0 = Infinity;
            let y0 = Infinity;
            let x1 = -Infinity;
            let y1 = -Infinity;
            const mark = (x: number, y: number, size: number) => {
                if (x < x0) x0 = x;
                if (y < y0) y0 = y;
                if (x + size > x1) x1 = x + size;
                if (y + size > y1) y1 = y + size;
            };

            heading.style.setProperty("--title-feather", `${FEATHER * span}px`);
            heading.style.setProperty("--title-front", `${-FEATHER * span}px`);
            heading.dataset.title = "playing";

            const frame = () => {
                const ms = performance.now() - start;

                /* The one layout read, and it is per frame on purpose. The
                   page can scroll mid-flight and the section's own reveal may
                   still be lifting the heading its last few pixels; this is
                   right through both, and it stops when the title does. */
                const box = heading.getBoundingClientRect();
                if (ms >= TOTAL) return finish();
                if (box.bottom < 0 || box.top > h) {
                    if (ms >= FORMED) return finish();
                    // Carried off before it was a word. Not seen, so not spent.
                    stopDrawing();
                    delete canvas.dataset.on;
                    since = overdue = 0;
                    return waitForCue();
                }

                heading.style.setProperty(
                    "--title-front",
                    `${(left + typeFront(ms) * span).toFixed(1)}px`,
                );

                // 2px of slack for antialiasing past the edges.
                if (x1 > x0) ctx.clearRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
                x0 = y0 = Infinity;
                x1 = y1 = -Infinity;

                const pulse = pulseAt(ms);
                if (pulse) {
                    ctx.globalAlpha = pulse.alpha * 0.7;
                    ctx.strokeStyle = warm[warm.length - 1];
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    const reach = 6 + 38 * pulse.reach;
                    ctx.arc(core.x, core.y, reach, 0, Math.PI * 2);
                    ctx.stroke();
                    mark(core.x - reach, core.y - reach, reach * 2);
                }

                corner.x = box.left;
                corner.y = box.top;
                for (const c of cells) {
                    if (!blockAt(block, c, ms, core, corner, cell, w)) continue;
                    ctx.globalAlpha = block.alpha;
                    ctx.fillStyle =
                        block.flash > 0
                            ? shade(lock, block.flash)
                            : shade(warm, (block.travel - 0.7) / 0.3);
                    ctx.fillRect(block.x, block.y, block.size, block.size);
                    mark(block.x, block.y, block.size);
                }
                ctx.globalAlpha = 1;
            };

            /* A ticker that stops delivering (a backgrounded tab) would leave
               the heading half masked, so a timer ends it regardless. */
            const failsafe = window.setTimeout(finish, TOTAL + 600);
            // The letters were read at this size. Rather than chase a resize
            // through three seconds, give the reader the finished title.
            window.addEventListener("resize", finish);
            stopDrawing = () => {
                gsap.ticker.remove(frame);
                window.clearTimeout(failsafe);
                window.removeEventListener("resize", finish);
            };
            gsap.ticker.add(frame);
            frame();
        };

        /* ── Never hide a title someone has already seen ──
           The section's header arrives on its own reveal, from opacity 0. If
           that has already run by the time this chunk and the font are ready
           (a slow connection, or a reload halfway down the page) the heading
           is on screen, and taking it away to bring it back would be worse
           than not playing at all. */
        const header = heading.closest<HTMLElement>(".work-head") ?? heading;
        const alreadySeen = () =>
            parseFloat(getComputedStyle(header).opacity) > 0.01;

        document.fonts
            .load(fontOf(heading), heading.textContent ?? "")
            .then(() => {
                if (over) return;
                if (!media.matches || alreadySeen()) return finish();
                heading.dataset.title = "armed";

                stopWaiting = onEntranceReady(() => {
                    waitForCue();
                    letGo = holdScroll(ceiling);
                });
            })
            .catch(finish);

        media.addEventListener("change", finish);
        return finish;
    }, []);

    return (
        <canvas
            ref={canvasRef}
            className="zone-title-canvas"
            aria-hidden="true"
            role="presentation"
        />
    );
}
