# Hero: notes for AI coding agents

Hero is a history-geography study app for students in one class. Students quiz themselves on where historical places are, compete on a shared leaderboard, and use study tools (Familiarize, Rapid Cram, Revisit the Forgotten). A steward (admin) edits the quizzes.

These notes override generic design presets. If a skill or preset disagrees with this file, this file wins.

## Design identity: keep it

Hero has a settled look. Refine it; don't replace it. A full redesign (a dark Linear-style look with a gold accent) was tried and rejected.

- **Palette.** The default colorway is navy and gold:
  - navy `--brand-600 #1a315e` (also `--brand-500 #1e3a6e`, `--brand-700 #15294d`)
  - gold `--sec #d4af37`
  - Defined in `css/night.css`.
  - Students can switch colorways (`html[data-theme=…]`), backgrounds (`html[data-bg=…]`) and fonts (`html[data-font=…]`). Use the variables (`--brand-*`, `--sec`, `--sec-rgb`, `--brand-rgb`, `--line`, `--field`, `--bg-base`, `--ink-500/800/900`) rather than raw colors, so every colorway keeps working.
- **Themes.** Light and dark are both supported (`html.dark`). Check both.
- **Type.** Serif headings plus a sans UI face, set per font preference by `--hero-font-display`, `--hero-font-body` and `--hero-font-ui` (`css/design-system.css`). The default preference is "editorial" (Lora + DM Sans). Labels, chips and buttons use `--hero-font-ui`. Use `tabular-nums` for scores, times and counts.
- **Voice.** Copy has a light historical flavor ("Set Forth", "Hall of Heroes", "Send a Word to the Scribes"). Keep it in titles. Keep instructions and errors plain.
- **Avoid the generated-look tells**, which were removed deliberately:
  - uppercase tracked labels
  - glows, text-shadows and gradient text
  - floating or ambient animation, and particles
  - hover lift on cards
  - identical card grids
  - emoji as icons
- **Radii.** Panels 16px, cards and chips 10px, controls `--hero-radius-control` (10px).
- **Motion.** Short and causal (about 140–240ms). Honor `prefers-reduced-motion` and `html[data-motion=off]`.
- **Buttons.** Use `.cm-btn` with `.go` (primary), `.ghost` (secondary) or `.danger` (destructive). Add `.ghost.danger` for outlined destructive and `.sm` for compact toolbars. These are styled in one place, `css/design-system.css`. Don't style buttons with ad-hoc Tailwind color stacks.
- **Accessibility.** Every icon-only button needs an `aria-label`. Keep visible focus rings, 44px touch targets and AA contrast in both themes.

`css/tokens.css` is a separate token set used only by `fallback.html`. Don't use it in the main app.

## Engineering rules

- **Plain scripts, shared global scope.** No bundler. Script order in `index.html` matters.
- **No inline handlers.** Name an action in markup, e.g. `<button data-on-click="startQuiz:default">`. Define it in `js/ui/actions.js` (`HERO_ACTIONS`). Supported events are click, change, input, keydown and submit. Inside an action, `this` is the element. Pass dynamic values with data attributes, e.g. `data-view`, `data-idx`.
- **Reacting to screen changes.** Register with `onViewChange(fn)`, or `onViewChange(fn, { before: true })` for cleanup before the new screen shows (`js/core/state.js`). Don't reassign `switchView`. The event `hero:viewchange` also fires on `document`.
- **Dialogs.** Use `customConfirm()` and `customPrompt()` (`js/ui/confirm-dialog.js`), never `alert`, `confirm` or `prompt`.
- **Styles.** Put a rule where its component is already styled instead of adding an override with `!important` in a later file. Load order:
  1. `styles.css`
  2. `premium.css`
  3. `night.css`
  4. …
  5. `design-system.css`
  6. `survey.css`
  7. `refine.css`
- **Third-party libraries** are pinned copies in `vendor/` (see `vendor/README.md`). Don't load scripts from CDNs.
- **After changing CSS classes in HTML or JS,** run `npm run build:css`.
- **After changing any asset,** run `npm run build`, which stamps `?v=` hashes.
- **Before committing,** run `npm test`. It is a headless-Chrome smoke test that checks:
  - the app boots
  - every `data-on-*` names a real action
  - nav and dialogs work
  - every button has an accessible name
- **Firestore rules** (`firestore.rules`) aren't deployed by pushing. Paste them into the Firebase console and publish. Leaderboard scores are validated there, so keep the score formula in `js/core/quiz.js` (`endQuizEarly`) and `plausibleScore` in the rules in sync.
- **Secrets** live in EdgeOne environment variables. Never commit them.
