"use client";

import dynamic from "next/dynamic";

import Reveal from "@/components/Reveal";
import CaseStudyZone from "@/components/CaseStudyZone";

/* The title, built out of the atlas. `ssr: false` like the other two canvases
   — it is decoration over a heading that is already in the HTML. */
import CanvasBoundary from "@/components/CanvasBoundary";

const ZoneTitle = dynamic(() => import("@/components/ZoneTitle/ZoneTitle"), {
    ssr: false,
});

/* ══════════════════════════════════════════════════════
   FeaturedWork — the case-study index

   Was three full case studies inline, ~1,300 lines in one
   scroll. They now live at /work/<slug>, and this is the
   index that sends readers there.

   #work stays a single section id: the LivingArchitecture
   stage contract, SideNav and the command palette all
   resolve getElementById("work"), so keeping the id means
   none of them need to know this changed at all.

   The flat card list is gone — CaseStudyZone renders the
   three as an immersive sequence instead. This component is
   now just the section shell and its header.
   ══════════════════════════════════════════════════════ */

export default function FeaturedWork() {
    return (
        <section id="work" className="relative section-y section-divide">
            <div className="section-container">
                {/* ── ONE COLUMN, NOT TWO, AND ONLY HERE ──
                    Every other section puts its headline left and its lead
                    right in a `.section-head` grid, asymmetric on purpose so
                    the two edges do not line up into a second implied centre.

                    This section keeps the asymmetry and changes what is on
                    the right: the atlas. `.section-head`'s grid spans the
                    full measure, which crosses the diagram's band at 1440 —
                    the same reason the acts below moved into the left band.
                    The right column is now the thing the section is about,
                    which is a better version of the same idea rather than an
                    exception to it. */}
                <Reveal className="work-head">
                    {/* "Projects", not "Case Studies". The ids are untouched —
                        #work still resolves for the atlas, the nav rail and
                        the palette — but the phrase a reader sees is the one
                        they use themselves. */}
                    <p className="label">Selected Work</p>

                    {/* THIS IS THE TITLE, NOT A STAND-IN FOR ONE. On a wide
                        screen `ZoneTitle` sends blocks out of the atlas to
                        build it and then reveals this element's own text
                        through them; everywhere else (no JS, a narrow screen,
                        reduced motion) it is simply here. The canvas reads the
                        letterforms, the size and the colour off this element,
                        so restyling it is all it takes to restyle the effect.

                        `data-zone-title` is how the canvas finds it. The size
                        is `.work-head-title`'s, in globals.css. */}
                    <h2 className="heading-lg mt-3 work-head-title" data-zone-title>
                        Projects
                    </h2>

                    {/* Twice the gap above it. The eyebrow is a label for the
                        title; the lead is a separate thought. */}
                    <p className="body-lg measure-tight mt-6">
                        Three systems built end to end — each one measured
                        against a real baseline and written up with its limits
                        intact.
                    </p>
                </Reveal>
            </div>

            {/* Ornament. The <h2> it draws over stays in the DOM and stays
                the heading either way, so a caught throw costs the animation
                and nothing else. */}
            <CanvasBoundary label="zone-title">
                <ZoneTitle />
            </CanvasBoundary>

            {/* The immersive sequence replaces the card list. Each panel
                still links to its /work/* route, so this is an index with a
                different presentation — not a duplicate of the case studies.
                Outside .section-container because the Double U-Net panel
                bleeds its architecture diagram to the viewport edge. */}
            {/* Wider than it was: the header ends in a display-scale title rather
                than a 38px line of type, and the zone below it is a full-bleed
                sticky region. 80px between the two read as a seam. */}
            <div className="mt-14 md:mt-24">
                <CaseStudyZone />
            </div>
        </section>
    );
}
