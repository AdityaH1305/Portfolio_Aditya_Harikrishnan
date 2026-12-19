import type Lenis from "lenis";
import type { VirtualScrollData } from "lenis";
/* Explicit `./scroll.ts`, NOT `@/lib/scroll`. This module is in
   lib/lenis.test.ts's own import graph, and Node's ESM resolver — which is
   what runs the tests — cannot resolve the `@/` alias or an extensionless
   specifier. CLAUDE.md's Commands section says not to "fix" these. */
import { JUMP_DURATION, JUMP_EASING } from "./scroll.ts";

/* ══════════════════════════════════════════════════════
   Lenis access + scroll locking

   A module singleton rather than context: every consumer
   needs the instance inside an event handler or effect,
   never during render, and two of them are loaded with
   dynamic({ ssr: false }). Context would buy nothing and
   cost a re-render.
   ══════════════════════════════════════════════════════ */

let instance: Lenis | null = null;
let lockCount = 0;

/**
 * Set by ScrollProvider on mount/unmount. Not for general use.
 *
 * A LOCK TAKEN BEFORE LENIS EXISTED IS STILL A LOCK, and this used to throw it
 * away — `lockCount = 0` on every registration.
 *
 * That is an ordering race with one guaranteed loser. ScrollProvider registers
 * from inside the gsap ticker, which first runs on the next animation frame,
 * and mount effects run before that frame. So the signal gate — which mounts
 * with the page and locks immediately — ALWAYS called `lockScroll()` against a
 * null instance, and this line then cleared the count it had just taken.
 *
 * The consequence was not the obvious one. `overflow: hidden` was still on the
 * root, so the scrollbar was gone and the wheel did nothing; but Lenis was
 * never stopped, and Lenis scrolls the window PROGRAMMATICALLY from the
 * ticker, which no overflow rule can prevent. The entrance looked locked and
 * the page underneath moved anyway, so pressing ENTER revealed the site
 * wherever the reader had got to.
 *
 * Unregistering still resets — that is a teardown, and the count belongs to
 * the instance that is going away.
 */
export function registerLenis(next: Lenis | null): void {
    instance = next;

    if (!next) {
        lockCount = 0;
        return;
    }
    if (lockCount > 0) next.stop();
}

export function getLenis(): Lenis | null {
    return instance;
}

/**
 * Reference-counted scroll lock.
 *
 * Counting is required, not defensive: choosing "Initialize System Stress
 * Test" in the command palette closes the palette (unlock) and opens the
 * game modal (lock) in overlapping effects. A naive stop()/start() pair
 * leaves the page either permanently locked or scrollable behind the modal,
 * depending on which effect runs last.
 */
export function lockScroll(): void {
    lockCount += 1;
    if (lockCount === 1) instance?.stop();
}

export function unlockScroll(): void {
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) instance?.start();
}

/* ══════════════════════════════════════════════════════
   A ceiling on the reader's own scrolling

   Not a lock. The page still moves, up is always free, and
   anything the reader deliberately jumps to still goes there.
   What it does is put a furthest point on FORWARD wheel and
   keyboard scrolling for as long as something needs to be
   seen. `ZoneTitle` is the one caller.

   ── WHY THE INPUT AND NOT THE POSITION ──
   A wheel flick does not move the page, it moves Lenis's
   TARGET, and the page then glides there over 1.8s. Watching
   the position and braking when it gets somewhere is too late
   (a hard flick covers 180px in its first frame) and looks
   like hitting a wall. Trimming the delta before Lenis adds
   it to the target means the glide was always going to end at
   the ceiling, so the page arrives on its ordinary curve.
   ══════════════════════════════════════════════════════ */

/** Document Y the page may not be scrolled past, or null for no limit. */
type Ceiling = () => number | null;

let ceiling: Ceiling | null = null;

/** How much of a forward `delta` fits under `limit`. Never negative: a target
    already past the limit is left alone rather than pulled back. */
export function forwardRoom(delta: number, target: number, limit: number): number {
    const room = Math.min(delta, limit - target);
    return room < 1 ? 0 : room;
}

/**
 * Lenis's `virtualScroll` option, installed by ScrollProvider. Runs before
 * Lenis reads the event, so the trimmed delta is the only one it ever sees.
 *
 * Returning false makes Lenis ignore the event WITHOUT cancelling it, and the
 * browser would then scroll natively straight past the ceiling. So a refused
 * event has to be cancelled here.
 */
export function guardScroll(data: VirtualScrollData): boolean {
    const { event, deltaY } = data;
    if (!ceiling || !instance || instance.isStopped) return true;
    if (deltaY <= 0 || event.ctrlKey || !event.type.includes("wheel")) return true;
    // A panel with its own scrolling is not the page.
    if ((event.target as Element | null)?.closest?.("[data-lenis-prevent]")) return true;

    const limit = ceiling();
    if (limit === null) return true;

    const room = forwardRoom(deltaY, instance.targetScroll, limit);
    if (room > 0) {
        data.deltaY = room;
        return true;
    }
    if (event.cancelable) event.preventDefault();
    return false;
}

/* Lenis leaves the keyboard to the browser, whose own smooth scrolling queues
   up repeated presses where nothing can see them. While a ceiling is up these
   keys go through Lenis instead, so they meet the same limit. `End` is not
   here: that is a request to be somewhere else, not to scroll. */
const KEY_STEP: Readonly<Record<string, (vh: number) => number>> = {
    ArrowDown: () => 40,
    PageDown: (vh) => vh * 0.9,
    " ": (vh) => vh * 0.9,
};

function guardKeys(e: KeyboardEvent): void {
    const step = KEY_STEP[e.key];
    if (!step || !ceiling || !instance || instance.isStopped) return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    // Anything focused that has its own use for these keys keeps them.
    const on = e.target as Element | null;
    if (
        on?.closest?.(
            "input, textarea, select, button, summary, video, [contenteditable], [role], [data-lenis-prevent]",
        )
    ) {
        return;
    }

    const limit = ceiling();
    if (limit === null) return;
    e.preventDefault();
    const room = forwardRoom(step(window.innerHeight), instance.targetScroll, limit);
    if (room > 0) instance.scrollTo(instance.targetScroll + room);
}

/**
 * Put a ceiling on forward scrolling until the returned function is called.
 *
 * `next` is asked on every input rather than once, because the caller's limit
 * moves and may stop applying (return null) before it lets go.
 */
export function holdScroll(next: Ceiling): () => void {
    ceiling = next;
    window.addEventListener("keydown", guardKeys);
    return () => {
        if (ceiling !== next) return;
        ceiling = null;
        window.removeEventListener("keydown", guardKeys);
    };
}

/**
 * Scroll to a section by id.
 *
 * `force` makes the scroll execute even while Lenis is stopped, which is
 * what lets the command palette scroll during its own close transition
 * instead of having the request silently dropped.
 *
 * ── THE CURVE IS PASSED EXPLICITLY, AND HAS TO BE ──
 * Without these two options Lenis fills them from the instance, which is the
 * WHEEL's tuning: 1.8s of ease-out expo, a curve that opens at ~6.9x its own
 * average speed. Over a section-to-section flight that is ~930px in a single
 * frame, and the page's scroll-linked systems render it as one jolt. See the
 * note above JUMP_EASING in lib/scroll.ts.
 *
 * components/ScrollProvider.tsx passes the SAME pair to Lenis's `anchors`, so
 * the nav rail and the command palette move identically. They must stay in
 * step; two ways of reaching the same section that feel different is worse
 * than either one being slightly wrong.
 */
export function scrollToSection(id: string, force = true): void {
    const el = document.getElementById(id);
    if (!el) return;

    if (!instance) {
        el.scrollIntoView({ behavior: "auto" });
        return;
    }
    instance.scrollTo(el, {
        force,
        duration: JUMP_DURATION,
        easing: JUMP_EASING,
    });
}
