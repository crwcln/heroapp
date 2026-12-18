# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Students in one class who study the course's map locations on their own devices, mostly in the run-up to map quizzes and tests. The site owner runs Hero as its steward: they edit the tours, post announcements and the changelog, and read feedback and analytics.

## Product Purpose
Hero is a map-based history quiz. Students learn where the places that shaped history are by naming marked places, finding named places, and revisiting the ones they miss. Success means a student can go into the class map quiz and place every location quickly and confidently.

## Positioning
Built around this class's own tours (1 Year and 2 Year collections) and maintained by a classmate-steward, with study tools tuned to the actual test: timed rounds, missed-place review, a 45-minute Rapid Cram pass, guided Familiarize, a shared Daily Challenge, and Clio, an AI study companion.

## Operating Context
Used in the browser on school laptops and phones, often in short sessions between classes or the night before a test. No student accounts: a Firebase guest session per browser, with an optional password profile that carries a name and score history across devices. Deployed on EdgeOne Pages with Firebase/Firestore.

## Capabilities and Constraints
- Game modes: Name the Place, Find the Land, Revisit the Forgotten; plus Rapid Cram, Familiarize, Daily Challenge, Private Charts (personal maps), Lost Legends (hidden).
- Hall of Heroes leaderboards per tour and for the Daily Challenge; scores use a points-plus-time-bonus formula.
- Steward tools: quiz editor, dev/maintenance screen, redeploy, announcements, changelog ("The Chronicle"), feedback inbox, analytics, device bans, class survey.
- Static site with classic scripts sharing one global scope; Tailwind v3 build plus hand-written CSS. No framework.
- Dark appearance only (decided December 2026); no user-selectable colorways, backgrounds or fonts.

## Brand Commitments
- Name: Hero, after Herodotus. The "H" mark in a rounded square. Gold is the brand colour and the single accent.
- Voice: playful archival vocabulary in labels and headings ("Hall of Heroes", "Send a Word to the Scribes", "The Chronicle", "Customs", "Victory Is Thine!", "So Noted"). Keep it.
- Tagline: "Studying, Redefined."
- AGENTS.md is the binding visual contract (Linear Precision with a gold accent).

## Evidence on Hand
Real content only: the tours and locations in Firestore, the quotes in `js/data/quotes.js`, the FAQ on the About page, the changelog entries. No testimonials, pricing or usage claims exist; do not invent them.

## Product Principles
1. The map is the work: get students into a round in as few steps as possible.
2. Practice what you miss: weak spots and missed places surface first.
3. Feel like a tool worth paying for: fast, calm, precise, never noisy.
4. One class, one steward: features serve this class's real tests, not a general audience.

## Accessibility & Inclusion
WCAG 2.1 AA contrast, keyboard access, visible focus, and reduced-motion support (system setting plus Hero's own Animations switch).
