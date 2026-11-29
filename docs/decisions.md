# Decisions log

Settled with Hanan in the design review of 2026-11-29. Newest decisions go at the bottom. Each line: what, and why.

## Direction and content

- **D1. Drop the v1 editorial design.** The serif/cream/orange look, numbered "00 / Hero" sections, mono uppercase labels and uniform cards read as AI-generated. Replaced by DESIGN.md v2.
- **D2. Visual reference: `reference_1.png`, feel only.** Take scale, whitespace, pill labels, experience rows, dark footer. Leave out logo marquee, statistics, testimonial and stock photos (invented content and template signals).
- **D3. Font: Schibsted Grotesk, one family.** Chosen from a specimen against Hanken and Familjen Grotesk; Instrument Sans rejected as too common in AI-built sites.
- **D4. Positioning: Software Engineer first.** Electrical engineering background, works where software meets hardware, languages from Python and JavaScript to Go, C# and C++, has written programs for robots and drones (not LLM applications for them). Modest tone.
- **D5. American spelling** ("center").
- **D6. Case-study Outcome sentences** as written in `src/data/projects.ts`: approved.
- **D7. CV side projects** shown as a compact "Other projects" list, including the CV's "threefold" figure for the package scanner.
- **D8. No phone number on the site.** The public CV PDF will be replaced by a copy without the phone number (Hanan to provide). Do not deploy publicly before the swap.
- **D9. No job-search statement** anywhere on the site.
- **D10. Contact:** dark footer with "Let's talk.", email as the main link, LinkedIn, Download CV.
- **D11. Photo optional.** Hero is designed type-only; a real photo slots in later if provided. Never a placeholder person.

## The Lab

- **D12. Mini 3D factory replaces the 2D Lab.** `ps-virtual-factory` (in the SNT folder) is inspiration only; nothing is copied, because it may be company property.
- **D13. Scenario:** one bottling-style line (infeed, filler, capper, vision inspection, case packer), real blocking and starving, three faults (bearing wear, overheating, jam), the existing z-score detector per station.
- **D14. 3D stack: react-three-fiber + drei**, loaded only when the Lab nears the viewport. It is the standard way to use three.js in React.
- **D15. Factory actions are a tool layer from day one** (`getLineStatus`, `getStation`, `injectFault`, `repairStation`, `setLineSpeed`, `explainAlarm`), each with a JSON schema, pure functions over the simulation state.
- **D16. Phase 1: operator panel only, no chat box.** A chat box that does nothing reads as unfinished. The chat appears in phase 2 when it works.

## Phase 2: assistant architecture (not built yet)

- **D17. Hosting: Cloudflare Pages**, code on GitHub, the static export plus one Pages Function at `functions/api/assistant.ts`.
- **D18. The browser never sees the Gemini key.** The key is a Cloudflare secret. The function receives the chat messages and the tool results, calls Gemini with tool declarations generated from the same schemas as D15, and returns either text or a tool call. Tools execute in the visitor's browser against their own simulated factory, so the server holds no state and touches nothing real. The function validates tool names and arguments against the schemas before returning them.
- **D19. Abuse and quota limits.** Turnstile token checked before the first message. Per visitor (IP): 5 messages a minute (Workers rate-limiting binding) and 20 a day (KV counter). Site-wide: 250 messages a day (KV counter; the Gemini key allows about 500). Input max 500 characters, short output cap, at most 4 tool steps per question, same-origin requests only, no prompt or key logging.
- **D20. Graceful failure.** Any limit, Turnstile failure or Gemini error returns a typed reason; the panel shows one plain line ("The assistant is resting for today; the factory still runs.") and the operator panel keeps working.
- **D21. Model: the cheapest Gemini Flash-Lite model** available when phase 2 is built.

## Engineering kept from v1

- **D22. Kept:** Next.js static export, TypeScript strict, Tailwind v4, Vitest, data files in `src/data`, the detector and its tests, SEO (metadata, sitemap, robots, JSON-LD, OG image), theme toggle logic, check scripts. Visual components are rebuilt.
- **D23. Open issue:** on this Windows machine the export writes case-page prefetch files under a different path than the browser requests (404 in the console, navigation still works). Verify on the Linux build used by Cloudflare before working around it.

## Process

- **D24.** Antigravity workers (`agy acp`) take well-specified milestones; Claude writes briefs, reviews and re-runs every check. The antislop delivery gate and a scripted click-through run before anything is called done.
- **D25. Factory review (Sonnet, 2026-11-29).** Fixed before the UI: named constants, no silent fault overwrite, stronger tests. Repair timing kept (the station runs again on the 16th tick, 4 s). Cycle times round up to whole ticks (packer about 14 percent slower than its spec); accepted, documented in code.
- **D26. Phase 2 to-do from that review:** map tool schemas to Gemini's schema subset (no `additionalProperties`, no empty `properties`) or use `parametersJsonSchema`; one shared `validateArgs(name, args)` reused by the Pages Function; one-sentence tool descriptions (fault effects, 100 = normal speed, station order); round floats in tool results; reject inherited properties in args; add buffers and stop reasons to `getLineStatus`.
- **D27. Reduced motion shows the 3D view paused** (static frame, Play to start) instead of a separate 2D drawing; the 2D drawing is kept for browsers without WebGL. One less code path, same outcome: nothing moves until the visitor asks.
- **D28. Known console warning:** react-three-fiber 9.8 still uses `THREE.Clock`, which three.js 0.187 marks as deprecated. It is a warning from the library, not an error; revisit when fiber updates.
