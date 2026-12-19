/* ══════════════════════════════════════════════════════
   The scroll lock

   One case here is a real bug that shipped: a lock taken
   before Lenis existed was silently discarded, so the
   entrance never actually stopped the page. It looked
   locked — the scrollbar was gone and the wheel did nothing
   — but Lenis kept scrolling the window programmatically
   from the gsap ticker, and no overflow rule prevents that.

   It is an ordering race with one guaranteed loser:
   ScrollProvider registers from inside the ticker, which
   first runs on the next animation frame, and mount effects
   run before that frame. The gate ALWAYS locked first.
   ══════════════════════════════════════════════════════ */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
    forwardRoom,
    guardScroll,
    holdScroll,
    lockScroll,
    registerLenis,
    unlockScroll,
} from "./lenis.ts";

/** Enough of Lenis to count calls. The module only ever uses these two. */
function fake() {
    const calls: string[] = [];
    return {
        calls,
        lenis: {
            stop: () => void calls.push("stop"),
            start: () => void calls.push("start"),
        },
    };
}

/** The module is a process-wide singleton; every case starts from nothing. */
function reset() {
    registerLenis(null);
}

test("A LOCK TAKEN BEFORE LENIS EXISTS IS STILL A LOCK", () => {
    /* The bug. `registerLenis` used to set `lockCount = 0`, so the entrance —
       which mounts with the page and locks immediately, long before the first
       animation frame — had its lock thrown away by the very call that made
       locking possible. */
    reset();
    lockScroll();

    const f = fake();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    registerLenis(f.lenis as any);

    assert.deepEqual(f.calls, ["stop"], "registering must honour a pending lock");
    reset();
});

test("registering with nothing pending does not stop the page", () => {
    reset();
    const f = fake();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    registerLenis(f.lenis as any);
    assert.deepEqual(f.calls, []);
    reset();
});

test("the count is what releases, not the last caller", () => {
    /* Reference counting is required rather than defensive: the command
       palette closes (unlock) while the game modal opens (lock) in overlapping
       effects, and a naive stop/start pair leaves the page either permanently
       locked or scrollable behind a modal depending on which ran last. */
    reset();
    const f = fake();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    registerLenis(f.lenis as any);

    lockScroll();
    lockScroll();
    assert.deepEqual(f.calls, ["stop"], "only the first lock stops");

    unlockScroll();
    assert.deepEqual(f.calls, ["stop"], "still held by the second lock");

    unlockScroll();
    assert.deepEqual(f.calls, ["stop", "start"], "the last release starts");
    reset();
});

test("over-unlocking cannot drive the count negative", () => {
    /* A negative count would swallow the next real lock entirely. */
    reset();
    const f = fake();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    registerLenis(f.lenis as any);

    unlockScroll();
    unlockScroll();
    lockScroll();
    assert.deepEqual(f.calls, ["start", "start", "stop"]);
    reset();
});

test("unregistering clears the count with the instance it belonged to", () => {
    reset();
    lockScroll();
    registerLenis(null);

    const f = fake();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    registerLenis(f.lenis as any);
    assert.deepEqual(f.calls, [], "a lock does not survive the instance");
    reset();
});

/* ══ The ceiling on forward scrolling ════════════════ */

/** `holdScroll` listens for keys; node has no window to listen on. */
const keys: ((e: unknown) => void)[] = [];
(globalThis as Record<string, unknown>).window = {
    innerHeight: 900,
    addEventListener: (_: string, fn: (e: unknown) => void) => void keys.push(fn),
    removeEventListener: (_: string, fn: (e: unknown) => void) =>
        void keys.splice(keys.indexOf(fn), 1),
};

function page(targetScroll: number, isStopped = false) {
    reset();
    const went: number[] = [];
    const lenis = {
        targetScroll,
        isStopped,
        stop() {},
        start() {},
        scrollTo: (y: number) => void went.push(y),
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    registerLenis(lenis as any);
    return { lenis, went };
}

function wheel(deltaY: number, over: Record<string, unknown> = {}) {
    let cancelled = false;
    const data = {
        deltaX: 0,
        deltaY,
        event: {
            type: "wheel",
            ctrlKey: false,
            cancelable: true,
            target: null,
            preventDefault: () => void (cancelled = true),
            ...over,
        },
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const passed = guardScroll(data as any);
    return { passed, cancelled, deltaY: data.deltaY };
}

test("with nothing holding, every wheel event passes untouched", () => {
    page(100);
    assert.deepEqual(wheel(5000), { passed: true, cancelled: false, deltaY: 5000 });
});

test("A FLICK IS TRIMMED TO THE CEILING, NOT REFUSED", () => {
    page(100);
    const release = holdScroll(() => 700);
    assert.deepEqual(wheel(5000), { passed: true, cancelled: false, deltaY: 600 });
    assert.equal(wheel(50).deltaY, 50, "short of the ceiling nothing changes");
    release();
});

test("AT THE CEILING THE EVENT IS CANCELLED, or the browser scrolls instead", () => {
    page(700);
    const release = holdScroll(() => 700);
    const w = wheel(300);
    assert.equal(w.passed, false);
    assert.equal(w.cancelled, true);
    release();
    assert.equal(wheel(300).passed, true, "released means released");
});

test("scrolling up, zooming and other panels are never held", () => {
    page(700);
    const release = holdScroll(() => 700);
    assert.equal(wheel(-400).deltaY, -400);
    assert.equal(wheel(300, { ctrlKey: true }).passed, true);
    assert.equal(wheel(300, { target: { closest: () => ({}) } }).passed, true);
    release();
});

test("a ceiling that does not apply, and a locked page, are left alone", () => {
    page(700);
    let release = holdScroll(() => null);
    assert.equal(wheel(300).deltaY, 300);
    release();
    page(700, true);
    release = holdScroll(() => 700);
    assert.equal(wheel(300).passed, true, "Lenis does its own refusing while stopped");
    release();
});

test("nobody is dragged backwards", () => {
    assert.equal(forwardRoom(100, 900, 700), 0);
    assert.equal(forwardRoom(100, 699.6, 700), 0, "a sliver is not a scroll");
    assert.equal(forwardRoom(100, 650, 700), 50);
});

test("THE KEYBOARD MEETS THE SAME CEILING", () => {
    const { lenis, went } = page(100);
    const release = holdScroll(() => 700);
    const press = (key: string, over: Record<string, unknown> = {}) => {
        let cancelled = false;
        for (const fn of [...keys]) {
            fn({
                key,
                target: null,
                defaultPrevented: false,
                preventDefault: () => void (cancelled = true),
                ...over,
            });
        }
        return cancelled;
    };
    assert.equal(press("PageDown"), true);
    assert.deepEqual(went, [700], "810px asked for, 600 given");
    lenis.targetScroll = 700;
    assert.equal(press(" "), true);
    assert.equal(went.length, 1, "held, and not handed to the browser");
    assert.equal(press("End"), false, "End is a jump, not a scroll");
    assert.equal(press("PageUp"), false);
    assert.equal(press(" ", { target: { closest: () => ({}) } }), false);
    release();
    assert.equal(keys.length, 0, "stops listening when let go");
});
