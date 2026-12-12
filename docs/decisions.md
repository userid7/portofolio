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

## Phase 2 design (2026-11-29, see `docs/phase2-assistant.md`)

- **D29.** The SNT projects (sentra-acs Copilot, Sentra Core evals) were studied for patterns only; no code is copied (same reason as D12).
- **D30. Supersedes D18.** The function runs the read tools itself on a snapshot the browser sends, and returns act tools as proposal cards that the visitor applies in the browser. One request per question; Apply costs no model call. The key still never reaches the browser.
- **D31. Scope:** chat with tools, a streamed trace that folds into "Checked N steps", Apply cards instead of confirm dialogs, a Lab case-study page, and about 20 eval cases with automatic checks. Roles dropped; manual retrieval (RAG) moves to phase 2b.
- **D32. Key:** a free-tier Gemini API key from AI Studio (the AI Pro subscription does not cover API use), with a one-line notice that questions go to Google Gemini.
- **D33. Model rotation:** an ordered chain of Flash-class models (free-tier limits are per model); 429 moves on, 5xx retries once then moves on; the answer shows which model replied.
- **D34. Limits count model calls**, not questions: 4 a minute and 12 a day per visitor, 250 a day site-wide.
- **D35. When all models are out:** offline answers for common questions, built from the detector's explanation and clearly labelled; the operator panel always works.
- **D36. English only.**

## Lab crew and phase 2 review (2026-11-30)

- **D37. The Lab crew.** Two small characters drawn in the machines' style: no fill (floor colour), a thin edge-coloured outline, softly curved line arms, no hands or legs. The **worker** wears a hard hat (low shell, one raised ridge, narrow brim, front peak) and reacts to the line: walks the walkway when all is normal, scratches its head with a "?" at a warning, jumps with a "!" at a fault, runs with both hands up when 3 or more stations are down, and works a repair from several spots (hammer front-left, tap front-right, a sweat break, a crouched last round). The **AI helper** (phase 2) is a smaller ball on a bamboo-copter propeller: it flies close and faces the visitor while thinking or answering, flies to the worker to point and light the job when a proposal is applied, and lounges asleep in its chair behind its desk when a limit is hit. Reference: `docs/lab-crew-prototype.html`. The worker ships now; the helper ships with phase 2. Both are decorative (`aria-hidden` canvas); the panel stays the accessible interface.
- **D38. Repair takes 8 seconds** (`REPAIR_TICKS` 32), up from 4 (D25), so the worker's repair animation fits inside a real repair. The animation never drives the simulation; it follows it.
- **D40. Raised arms are 1.8x long in the Lab** (the prototype used 1.35x). At the Lab camera distance 1.35x read as stubs beside the hat; Hanan chose 1.8x. Hanging arms are unchanged. Constant `RAISED_ARM` in workerRig.ts.
- **D39. Phase 2 review outcomes** (Sonnet review of `docs/phase2-assistant.md`, accepted by Hanan). Supersedes D19, D21 and the per-minute part of D34:
  - Limits are two daily KV counters (12 model calls a visitor, 250 site-wide), checked at the start of a question and updated once at the end; if KV fails the assistant refuses. No Workers rate-limiting binding (not available to Pages Functions). When a limit is hit the helper is shown asleep and the suggested questions get offline answers.
  - Visitors in the EEA, UK and Switzerland get the offline answers (free-tier Gemini terms). Never attach billing to the Gemini project; use a personal AI Studio project.
  - Act tools return `proposed_not_applied` to the model and drop no-op proposals; the grounding guard appends a fixed line instead of replacing the answer; answers are labelled with the line time they describe; one question at a time.
  - Turnstile token per question; visitor key is the IP (IPv6 /64) HMAC'd with a secret; deployment details (function tsconfig, `_routes.json`, `.dev.vars` ignored, wrangler config) go in the phase 2 doc; evals start as 8 Vitest cases.
  - A one-hour Gemini compatibility test runs before the function is built.
  - Also superseded by this entry: D16 "appears only when it works" (the Ask tab is always visible), D20's wording (the helper is shown asleep), the 5xx retry in D33 (dropped), and D31's 20 eval cases (start with 8). Error code for blocked regions: `region`.

- **D41. Lab panel in plain language** (2026-12-12, after an antislop review). The selected station opens in place with its health track (warning and fault lines), the fault choice and one main button that follows the state (break, repair, repairing). A plain caption with a status mark sits above the 3D view; counters sit below it. Engineer numbers live in a closed "Details for engineers" section. The 3D picture is sticky on phones too. "Why a small model" and "Built with Next.js" are removed.
- **D42. Slower line** (2026-12-12). Station cycle times are 1.6 times longer and bearing and overheating build at 0.6 of their old rate. Repair (8 s) and the safety stop (3 s) are unchanged.
- **D43. End of the line: robot palletizer and forklift** (2026-12-12). Five stations: Filler, Capper, Vision inspection, Case packer, Robot palletizer; the infeed conveyor is removed and bottles enter on a plain belt. The case packer closes a box every 6 bottles; the robot stacks boxes on a pallet; at 5 boxes a forklift swaps the full pallet for an empty one in about 8 s while the robot waits. The palletizer is a full station with sensors, faults and repairs. Prototype: docs/lab-palletizer-prototype.html.
- **D44. Hover, right-click and machine animations in the 3D view** (2026-12-12). Hover cards for machines and the worker; a right-click or long-press menu on machines that follows the panel's rules; machines shake with vibration, tint and show heat lines when hot, and jolt on a jam. Pointer only for opening the menu; the panel stays the accessible interface.
- **D45. Lab on phones** (2026-12-12). Touch swipes over the 3D view scroll the page and taps pick a machine; turning the view is mouse only. A tap scrolls the opened station row into view below the sticky picture. The picture is wider and shorter on phones. The selected machine's name label sits above its status lamp, never on it.
- **D46. Production dashboard** (2026-12-12, kept very simple for a small lab at Hanan's request). One full-width card below the Lab grid, outside the sticky picture's column: totals for bottles packed, pallets shipped and reject rate; bottles packed per minute over the last 2 minutes (one ink line, a point every 5 s, hover readout); uptime per machine as one bar, the share of the last 2 minutes not stopped by a fault (jam, safety stop, repair). Waiting and blocked count as up, so a healthy line reads 100%. The counters under the 3D view move into the card. Only simulation data; no targets or trends.
- **D47. Gemini compatibility spike results** (2026-12-12). Run with Hanan's personal AI Studio key from the gitignored `.env` (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_BASE_URL`), key never printed. gemini-3.1-flash-lite, gemini-flash-latest and gemini-flash-lite-latest all completed the read-then-act loop on the OpenAI-compatible endpoint. Every tool call carries `extra_content` (the thought signature): echoing the assistant message verbatim works, stripping it is a 400, so the verbatim rule in the phase 2 doc is required. Tool call ids were always present; calls came one at a time (no parallel calls seen). At a 16-token cap `finish_reason` is `length`; gemini-flash-latest returned no text at all there (thinking used the budget), so the 800-token cap stays and an empty `length` answer moves to the offline reply. Not measured: the 429 body and the free-tier numbers per model (read them in AI Studio). Chain to start with: gemini-3.1-flash-lite, gemini-flash-lite-latest, gemini-flash-latest.
