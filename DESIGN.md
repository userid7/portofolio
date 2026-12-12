# DESIGN.md: Hanan Abiyyi portfolio (v2)

Source of truth for look and feel. Replaces the v1 "minimal editorial" direction (see `docs/decisions.md` D1). If something is not covered here, choose the plainer option and log it in `docs/decisions.md`.

## 1. Purpose and audience

- **Goal:** in under 60 seconds a recruiter, engineering manager or engineer understands: software engineer, electrical engineering background, works where software meets hardware. Then they open a case study, play with the factory, and download the CV.
- **Readers:** technical recruiters (skim), engineering managers (depth and judgement), engineers (taste and rigor).
- **Tone:** modest, plain, specific. Say what was built and with what. No claims of mastery, no hype.

## 2. Direction

A clean white page with a very large grotesk headline, small pill labels, generous space and black as the only strong color. Inspired by `reference_1.png` for feel only: we take the scale, whitespace, pill labels, experience rows and dark footer. We do not take its logo marquee, statistics, testimonial or stock photos.

**Identity motif:** industrial safety yellow, used only as a small signal (pill dots, the live product in the factory, focus and the active row marker). It ties the site to factories and hardware without coloring the page.

Dials: **ENERGY 2 / RHYTHM 2 / MOTION 2.** The Lab is the one place with continuous motion.

## 3. Tokens

### 3.1 Color

Defined once as CSS variables with `light-dark()`; Tailwind maps them. No hex values in components.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#FFFFFF` | `#0F0F0F` | Page |
| `--band` | `#F4F4F2` | `#181818` | Alternate section band, cards |
| `--text` | `#111111` | `#F2F2F0` | Primary text |
| `--muted` | `#5E5E5B` | `#A3A3A0` | Secondary text |
| `--rule` | `#E3E3E0` | `#2A2A2A` | Hairlines, card borders |
| `--inverse-bg` | `#111111` | `#000000` | Dark card, footer |
| `--inverse-text` | `#F2F2F0` | `#F2F2F0` | Text on inverse |
| `--signal` | `#F2C200` | `#F2C200` | Identity motif. Fill only, never text on white. Text on it is `--text` light. |
| `--ok` / `--warn` / `--fault` | `#15803D` / `#B45309` / `#B91C1C` | `#4ADE80` / `#FBBF24` / `#F87171` | Lab station status only |

Rules: all text AA (4.5:1, 3:1 for 24px+). Status is always color + shape + word.

### 3.2 Type

One family: **Schibsted Grotesk** (self-hosted via `next/font`, weights 400, 500, 600). Hierarchy comes from size and weight, not from extra families. Numbers use `tabular-nums`. No monospace on the page except inside code-like readouts in the Lab panel (system mono).

| Style | Size | Line height | Tracking |
| --- | --- | --- | --- |
| Hero title | `clamp(56px, 13vw, 168px)`, 500 | 0.92 | -0.04em |
| H2 | `clamp(30px, 4vw, 44px)`, 500 | 1.1 | -0.02em |
| H3 | 22px, 500 | 1.25 | -0.01em |
| Year (experience) | `clamp(24px, 3vw, 36px)`, 400 | 1 | -0.02em |
| Body large | 19px | 1.55 | 0 |
| Body | 16px | 1.6 | 0 |
| Small | 14px | 1.5 | 0 |
| Pill label | 13px, 500 | 1 | 0 (no uppercase) |

Measure: paragraphs max 60ch.

### 3.3 Space, layout, shape

- Container max 1200px; side padding 20px mobile, 48px from 1024px.
- Section padding 72px mobile, 120px desktop. Section header: pill label above an H2 on the left, a short muted note on the right (desktop).
- Radius: 999px for pills and buttons, 16px for cards and the Lab canvas, 0 for rows.
- No shadows, no gradients, no glass. Depth comes from the band color, rules and the one inverse card.

### 3.4 Motion

- Hover: experience rows get the `--band` background over 150ms; cards change border to `--text`.
- Reveal: 8px fade-up once on scroll (CSS scroll-driven, no JS), only for section bodies, not the hero.
- `prefers-reduced-motion`: no reveal, Lab does not autoplay (static frame plus Play).
- No marquee, parallax, cursor effects or scroll-jacking.

## 4. Page structure

Single page plus `/work/[slug]`. Top bar: name (left), section links (center, desktop), theme toggle and a "Download CV" pill (right). Mobile: name, CV pill, Menu.

| Section | Layout |
| --- | --- |
| Hero | Huge "Software Engineer" title bottom-left. Right column: a short intro line and contact links. Optional photo slot top-right, shown only when a real photo exists (no placeholder). Facts row below: location, languages, email. |
| About (pill "About me") | H2 one-line statement left, About paragraph, then focus list as plain rows. |
| Selected work (pill "Selected work") | First case study as the large inverse (black) card; the other four as band cards in a 2x2 grid. Each card: category pill, title, one-line summary, stack line, a small ↗ (it opens a page). Below: "Other projects" as compact rows (name, one line, stack). |
| The Lab (pill "The Lab", band background) | Section header, then the 3D factory canvas (16px radius) with the operator panel beside it on desktop and below it on mobile. Caption: plain-language status above the canvas, the interaction hint below. Then a full-width "Production" card: three totals, a bottles-per-minute line chart (last 2 minutes, ink line) and uptime bars per machine. |
| Experience (pill "Experience") | Full-width rows: role and company left, 2 to 4 bullets in muted small text, large years right. Then skills as three columns of grouped plain lists, then education. |
| Contact (inverse footer) | "Let's talk." huge, email as the main link, LinkedIn and a "Download CV" pill. Bottom row: copyright. |

## 5. Components

- **Pill label:** 1px `--text` border, 999px radius, 6px 14px padding, 13px 500, with a 6px `--signal` dot before the text.
- **Button primary:** `--text` fill, `--bg` text, pill, min 44px. Hover: `--signal` fill, `--text` light text.
- **Button secondary:** 1px `--text` border, pill. Hover: `--band` fill.
- **Link:** underline offset 4px, thickness 1px; hover removes nothing, changes color to `--muted`.
- **Card:** `--band` fill, 16px radius, 28px padding, 1px transparent border that becomes `--text` on hover. Inverse card: `--inverse-bg`, `--inverse-text`.
- **Experience row:** top rule, 24px vertical padding, hover band, years right aligned.
- **Focus ring:** 2px `--text` outline with a 2px `--signal` inner ring (box-shadow ring, not elevation), always visible on keyboard focus.

## 6. The Lab: mini 3D factory

- **Scene:** one compact bottling line, viewed from a fixed three-quarter angle (orthographic camera, slight orbit allowed by drag, no zoom by wheel so the page still scrolls). Stations: Infeed conveyor, Filler, Capper, Vision inspection (with reject bin), Case packer. Low-poly shapes built in code, light gray and white materials with dark edges. Bottles are the only moving `--signal` objects. Each station has a stack light that shows its status.
- **Simulation:** real line logic. Stations have cycle times and small buffers; a stopped station blocks upstream (buffer fills) and starves downstream. Each station has temperature, vibration and current sensors with noise.
- **Faults:** bearing wear (vibration drifts up), overheating (temperature climbs), jam (station stops, current spikes, line blocks and starves).
- **Detector:** the existing rolling z-score detector per station: healthy, drifting, faulty.
- **Operator panel (phase 1):** station list with status (shape + word + color), selected station readings and anomaly score, buttons: Inject fault (choose type), Send repair, Line speed slider, Play/Pause. An event log explains each alarm in one plain sentence ("Capper vibration is 4.1 deviations above its learned normal over the last 5 readings, so it is drifting."). All actions go through the factory tool layer (section 7).
- **Assistant (phase 2):** the Ask tab is always visible next to Controls. It calls the same tools and proposes changes as cards the visitor applies. When the AI is unavailable or a limit is hit, it shows the helper asleep and gives offline answers for the suggested questions. The operator panel always works.
- **Crew:** a worker reacts to the line, and the AI helper character appears with phase 2 (D37, `docs/lab-crew-prototype.html`).
- **Honesty:** a visible caption says all data is simulated in the browser.
- **Performance and fallbacks:** the 3D bundle loads only when the Lab nears the viewport. Rendering pauses off-screen and when paused. DPR capped at 1.5. Reduced motion: the 3D view stays paused until Play. No WebGL: a static 2D line drawing with the same operator panel.
- **Accessibility:** the canvas is decorative (`aria-hidden`) with a text description; the operator panel is the full accessible interface (keyboard, labels, live region for new alarms).

## 7. Content and voice

- First person, modest, specific. No "passionate", "expert", "cutting-edge", "seamless". No exclamation marks, no emoji, no em dashes.
- American spelling.
- No internal product names. No invented numbers; the only number claim is the one from the CV (package scanner, "threefold").
- No phone number anywhere on the site, and no job-search statement.

## 8. Accessibility and quality bar

WCAG 2.2 AA, semantic landmarks, one H1 per page, skip link, visible focus, 44px targets, works from 360px to 1600px, light and dark theme (system default plus toggle saved in `localStorage`, no flash). Lighthouse mobile 95+ on all four categories for the home page with the Lab not yet loaded.
