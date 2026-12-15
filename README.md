# Aditya Harikrishnan — Portfolio

A modern, interactive developer portfolio built with Next.js, showcasing projects across machine learning, full-stack development, computer vision, and systems engineering.

**Live Site:** [adityaharikrishnan.vercel.app](https://adityaharikrishnan.vercel.app)

---

## Overview

This portfolio is an interactive exploration of my work, technical interests, and ongoing projects. It combines structured content with generative visuals, interactive experiences, and performance-conscious animations to create a portfolio that goes beyond a conventional project showcase.

---

## Features

- Generative canvas-based system atlas that evolves as you navigate through the portfolio
- Interactive project showcases with expandable previews
- Walkthrough videos loaded progressively as they enter the viewport
- Command palette with `Ctrl` / `Cmd` + `K` navigation
- Hidden interactive easter egg
- Responsive layouts across desktop and mobile
- `prefers-reduced-motion` support throughout the experience
- Lazy loading for visual and media assets

---

## Tech Stack

| Category | Technologies |
| --- | --- |
| **Framework** | Next.js 16, React 19, TypeScript |
| **Styling** | Tailwind CSS v4 |
| **Typography** | Inter, JetBrains Mono |
| **Animation** | GSAP, Lenis |
| **Visuals** | Custom canvas-based generative rendering |
| **Deployment** | Vercel |

> Design tokens are managed through `app/globals.css`, with no separate Tailwind configuration file.

---

## Selected Projects

### Ludex

A hybrid recommendation engine for Steam games combining content-based and collaborative filtering approaches.

- **+27% Precision@20** over the content-based baseline
- **+13% Precision@20** over collaborative filtering alone
- Trained and evaluated across **57,000+ titles and 1,200+ players**
- Combines TF-IDF-based content representations with collaborative filtering
- Full technical report available through the portfolio

### Gait Recognition via Multi-Modal Fusion

A multi-modal gait recognition system exploring the fusion of complementary gait representations for person identification.

- **98% Rank-1 accuracy** under normal walking conditions
- Explores multi-modal feature fusion for gait-based recognition
- Combines complementary visual representations to improve recognition performance

### Modified Double U-Net

A modified semantic segmentation architecture based on the Double U-Net framework, developed for medical image segmentation.

- **95.94% mean IoU**
- **1.58 percentage point improvement** over the baseline
- Explores architectural modifications to improve segmentation performance
- Evaluated on medical ultrasound imagery

---

## Technical Focus

My work sits at the intersection of:

- Machine learning and intelligent systems
- Backend engineering and APIs
- Full-stack application development
- Computer vision
- Recommendation systems
- System and application design

I enjoy building systems where data, engineering, and usability come together to solve practical problems.

---

## Development

```bash
npm install
npm run dev        # local dev server
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm test           # unit tests (node:test, no runner needed)
npm run build      # production build
```

CI runs lint, typecheck, tests and a build on every push to `main` and every pull request.

---

## Environment

Both variables are optional — the site builds and runs with neither set.

| Variable | Default | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://adityaharikrishnan.vercel.app` | The canonical origin. Feeds `metadataBase`, `sitemap.xml`, `robots.txt` and the JSON-LD, so a custom domain is this one variable. |
| `NEXT_PUBLIC_GA_ID` | *(unset)* | GA4 measurement ID, `G-XXXXXXXXXX`. Unset, no Google script is rendered at all. |

`NEXT_PUBLIC_*` values are **inlined at build time** — changing one in Vercel
does nothing until the next deploy.

Analytics is Vercel Web Analytics (cookieless, same-origin) plus GA4. To stop
counting your own visits on a device, load the site once with `?analytics=off`;
`?analytics=on` reverses it.

---

## Connect

**Portfolio:** [adityaharikrishnan.vercel.app](https://adityaharikrishnan.vercel.app)  
**LinkedIn:** [linkedin.com/in/aditya-harikrishnan-3932192a4](https://www.linkedin.com/in/aditya-harikrishnan-3932192a4/)


---

## License

Copyright (c) 2026 Aditya Harikrishnan. **All rights reserved.**

The source is public to read, not to reuse. Copying, redeploying or rebranding this site, its design, content or assets requires written permission. See [LICENSE](LICENSE).
