# DESIGN.md: Hanan Abiyyi Portfolio

This file is the single source of truth for how the site looks and feels. If a rule here conflicts with a default from a library or template, this file wins. If something is not covered, choose the option that is calmer, plainer and more precise.

## 1. Purpose and audience

- **Goal:** help recruiters, hiring managers and engineers understand in under 60 seconds that Hanan is a credible Software Engineer / AI Engineer, then give them a reason to open a case study and download the CV.
- **Primary readers:** technical recruiters (skim), engineering managers (scan for depth), fellow engineers (look for taste and rigour).
- **What the design must communicate:** precision, honesty, practical AI. No hype, no buzzwords, no stock imagery.

## 2. Style direction: minimal editorial

The site reads like a well-set technical journal. Quiet, confident, lots of whitespace, strong grid, thin rules, numbered sections. One accent colour. One playful moment (The Lab) that shows how he thinks about small AI and digital twins.

Words to design by: **precise, calm, typographic, honest.**
Words to avoid: flashy, futuristic, neon, glassmorphism, gradient, "cutting-edge".

## 3. Design tokens

### 3.1 Colour

Define as CSS variables and map into Tailwind theme colours. Never hard-code hex values in components.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#FAF8F4` | `#121212` | Page background |
| `--surface` | `#FFFFFF` | `#1A1A1A` | Cards, Lab panel |
| `--text` | `#1A1A1A` | `#F2EFE9` | Primary text |
| `--text-muted` | `#5F5F5F` | `#A8A39A` | Secondary text, captions |
| `--rule` | `#E4E0D8` | `#2E2E2E` | Hairlines, card borders |
| `--accent` | `#C2410C` | `#FB923C` | Links, active states, live data in The Lab |
| `--accent-ink` | `#FFFFFF` | `#121212` | Text on accent fills |
| `--ok` | `#15803D` | `#4ADE80` | "Healthy" state in The Lab |
| `--warn` | `#B45309` | `#FBBF24` | "Drifting" state |
| `--fault` | `#B91C1C` | `#F87171` | "Faulty" state |

Rules:
- Body text must meet WCAG AA (4.5:1). `--text-muted` on `--bg` must also pass; adjust if not.
- The accent is used sparingly: links, one button style, section numbers, the Lab's live line. Never as a large background fill except the Download CV button.
- Status colours must also differ by label and shape, not by colour alone.

### 3.2 Typography

Load with `next/font`, self-hosted, `display: swap`.

| Role | Font | Weights | Notes |
| --- | --- | --- | --- |
| Display / headings | Fraunces | 400, 600 (plus italic 400) | Use italic sparingly, one emphasised phrase in the hero |
| Body / UI | Inter | 400, 500 | |
| Labels / code / numbers | JetBrains Mono | 400, 500 | Section numbers, tags, tech stacks, captions |

Scale (desktop / mobile), line height in brackets:

| Style | Desktop | Mobile |
| --- | --- | --- |
| Hero H1 | 76px (1.02), tracking -0.02em | 40px (1.08) |
| H2 section title | 40px (1.1) | 30px (1.15) |
| H3 card title | 26px (1.15) | 22px (1.2) |
| Body large | 19px (1.55) | 17px (1.55) |
| Body | 16px (1.6) | 16px (1.6) |
| Small / caption | 14px (1.5) | 14px (1.5) |
| Mono label | 12 to 13px, uppercase for tags, tracking 0.04em | same |

Measure: body paragraphs max 62ch.

### 3.3 Spacing and layout

- 8px base unit. Section vertical padding 96px desktop, 64px mobile.
- 12-column grid, 24px gutters, content max-width 1100px, side padding 24px mobile and 72px desktop.
- Hairline rules (1px, `--rule`) separate sections and sit at the top of each section header. A heavier 1px `--text` rule opens the main sections.
- Radius: 0 for cards and buttons (square, editorial). Only the Lab's small chips may use 2px.
- No shadows. Depth comes from borders and contrast only.

### 3.4 Motion

- Fade-up (12px, 400ms, ease-out) on first scroll into view; stagger cards by 60ms.
- Link underline slides in over 200ms.
- Everything respects `prefers-reduced-motion: reduce` (no transform animation, no auto-moving charts; The Lab shows a static frame with a Play button).
- No parallax, no scroll-jacking, no cursor effects.

## 4. Page structure

Single page, sticky slim top bar (name left; section links and the Download CV button right; collapses to a simple menu on mobile).

| # | Section | Layout notes |
| --- | --- | --- |
| 00 | Hero | Label column (2 cols) + headline (7 cols) + fact strip (3 cols). Two buttons: View projects (filled), Get in touch (outlined). |
| 01 | About | One short first-person paragraph (max 70 words), focus list (3 items), fact strip repeated on mobile. |
| 02 | Selected work | Grid of 5 case-study cards (3 columns desktop, 1 mobile). Each card: mono category tag in accent, serif title, 1 to 2 line summary, mono stack line at the bottom. Cards open an in-page expandable detail or a `/work/[slug]` page (see prompt). |
| 03 | The Lab | Full-width dark panel (`--text` background in light mode, `--surface` in dark mode). See section 6. |
| 04 | Experience and skills | Left: vertical timeline of roles. Right: skills grouped under mono labels. |
| 05 | Contact | Large serif line, email, LinkedIn, Download CV. Footer with year and "Built with Next.js". |

## 5. Components

- **Button primary:** filled `--text`, text `--bg`, 14px 22px padding, no radius. Hover: background becomes `--accent`, text `--accent-ink`.
- **Button secondary:** 1px `--text` border, transparent. Hover: border and text `--accent`.
- **Link:** `--text` with a 1px underline offset 4px; hover colour `--accent`.
- **Card:** `--surface` or transparent, 1px `--rule` border, 24px padding, hover raises border to `--text` (no movement).
- **Tag:** mono, 12px, uppercase, `--accent` text, no background.
- **Section header:** mono label `NN / Title` on the left, optional count or note on the right, 1px rule above.
- **Fact strip item:** mono 12px label in `--text-muted`, value in Inter 14px, 1px `--rule` above.
- **Timeline item:** mono dates, serif role title, company in Inter, 2 to 4 bullet points max.
- **Focus ring:** 2px `--accent` outline, 3px offset, always visible on keyboard focus.

## 6. The Lab (signature section)

A live, client-side demo that shows what "small AI" means.

- A stylised production line in SVG with three machines (motor, pump, conveyor), thin lines, no fills except status dots.
- Each machine has simulated sensors (temperature, vibration, current) updated every 500ms with noise. A small sparkline per machine uses the accent colour.
- A tiny anomaly detector in TypeScript (rolling z-score, or a 2-layer autoencoder under 100 lines) scores each machine: healthy, drifting, faulty, with a confidence bar.
- Click or press Enter on a machine to inject a fault (bearing wear, overheating, current spike). The affected sensor turns to the status colour and the detector reacts within a few seconds.
- A "Model" panel shows model size in KB and per-inference time from `performance.now()`.
- A caption states plainly that the data is simulated, then explains in three sentences why small on-device models matter for edge and IoT.
- Pause when off-screen (IntersectionObserver). Keyboard operable. Reduced-motion: static frame and a Play button.

## 7. Content and voice

- First person, plain and specific, short sentences. Say what was built and with what.
- Do not invent metrics, customer names or awards. If a number is not in the content files, leave it out.
- Do not name internal company products. Describe them generically (for example "an enterprise AI assistant platform").
- British or American spelling: use American, consistently.
- No emoji, no exclamation marks, no "passionate", "cutting-edge", "synergy", "leverage".

## 8. Accessibility and quality bar

- WCAG 2.2 AA. Semantic landmarks (`header`, `nav`, `main`, `section` with headings, `footer`), one H1, logical heading order.
- Skip-to-content link. Visible focus states. Touch targets at least 44px.
- Images (if any) have alt text; decorative SVG is `aria-hidden`; the Lab SVG has a text description and its controls are real buttons.
- Lighthouse mobile target: 95 or higher for Performance, Accessibility, Best Practices and SEO.
- Works from 360px to 1600px wide. Dark mode follows the system and has a manual toggle stored in `localStorage` (wrapped in try/catch).

## 9. Do and don't

| Do | Don't |
| --- | --- |
| Use whitespace and rules to organise | Add gradients, shadows or glass effects |
| Keep one accent colour | Introduce extra brand colours |
| Write specific, verifiable statements | Use superlatives or buzzwords |
| Show real stack names | Use generic tech-logo walls |
| Keep motion subtle and optional | Auto-play anything that moves without a pause control |

## 10. Alternate style directions (swap only if asked)

If the editorial direction is replaced, keep sections, content and The Lab logic; change only tokens and component styling.

| Direction | Palette | Type | Character |
| --- | --- | --- | --- |
| Technical terminal | `#0B0F14` bg, `#D7E0EA` text, `#7CFFB2` accent | JetBrains Mono throughout, Inter for long text | Hero as a terminal session; cards as modules with status |
| Swiss bold type | `#FFFFFF` bg, `#111111` text, `#E10600` accent | Space Grotesk, very large display sizes | Name set at 160px, hard black rules, numbered grid |
| Digital twin blueprint | `#0E3A5C` bg, `#EAF4FF` text, `#38BDF8` accent | Space Grotesk, IBM Plex Mono | Blueprint grid, schematic line drawings, sensor callouts |
