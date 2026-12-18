# Configuration guide

Use this guide to find the right place for a setting. Public site settings live in source files; passwords, private keys, and deploy tokens belong only in EdgeOne environment variables.

## The first files to edit

| What you want to change | Where to change it |
| --- | --- |
| Site name, data namespace, version, tagline, intro film, or feature switches | [`js/00-site-config.js`](js/00-site-config.js) |
| Visitor message shown while Dev Mode is enabled | Admin panel → **Dev Mode** → Visitor construction message |
| Firebase browser app/project | [`js/02-firebase-config.js`](js/02-firebase-config.js) |
| Colors, fonts, or visual theme | [`css/night.css`](css/night.css), [`tailwind.config.js`](tailwind.config.js), and [`css/styles.css`](css/styles.css) |
| Navigation labels and page layout | [`index.html`](index.html) |
| Historical quotes | [`js/data/quotes.js`](js/data/quotes.js) |
| Intro scenes and loading facts | [`js/features/intro.js`](js/features/intro.js) and [`js/features/settings.js`](js/features/settings.js) |
| Hidden Lost Legends places | [`js/features/secret.js`](js/features/secret.js) |
| Flappy Bird tuning defaults | [`js/features/flappy-bird.js`](js/features/flappy-bird.js) |
| Firebase database access | [`firestore.rules`](firestore.rules) |

## When duplicating the site

1. In `js/00-site-config.js`, choose a unique `id` and set the site's `name` and other display settings. The `id` separates this site's Firestore records from other copies using the same database.
2. In `js/02-firebase-config.js`, use the web app values from the Firebase project for this copy.
3. In Firebase Console, create Firestore, enable **Anonymous** under Authentication > Sign-in method, add the deployed domain to authorized domains, and publish `firestore.rules`. Keep student email/password and social sign-in providers disabled.
4. Set the EdgeOne environment variables below. Firebase Admin service-account values must belong to the same project as the browser config.

The Firebase web config is public browser configuration. It is not a service-account credential. Keep service-account private keys, admin passwords, GitHub tokens, and AI provider keys out of the repository and browser code.

## EdgeOne environment variables

Set these in the EdgeOne Pages project settings. Never commit real values.

| Variable | Required | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Yes | Steward/admin sign-in and signing server-side admin sessions |
| `DEV_ACCESS` | Yes for early access | Unlocks the launch countdown and development mode controls; `DEV_PASSWORD` remains supported as a legacy fallback |
| `FIREBASE_CLIENT_EMAIL` | Yes for secure steward sign-in, push sending, and server boundary builds | Firebase service-account email |
| `FIREBASE_PRIVATE_KEY_1` … `FIREBASE_PRIVATE_KEY_N` | Yes for secure steward sign-in, push sending, and server boundary builds | Private key split into chunks no longer than 450 characters; one `FIREBASE_PRIVATE_KEY` value is also supported |
| `FIREBASE_API_KEY` | Yes for Clio | The public Firebase web API key from `js/02-firebase-config.js`; used by the server-side Firebase Auth verification request |
| `DEPLOY_WEBHOOK_URL` | Yes for redeploy and boundary rebuild | EdgeOne build/deploy webhook URL |
| `GITHUB_TOKEN` | Yes for redeploy and boundary rebuild | GitHub token with repository contents read/write access |
| `GITHUB_REPOSITORY` | Yes for redeploy and boundary rebuild | Repository as `owner/name` |
| `DEPLOY_BRANCH` | Optional | Branch to commit to; defaults to `main` |
| `GEMINI_API_KEY` | Optional | Enables Clio AI |
| `FIREBASE_WEB_PUSH_VAPID_KEY` | Yes for push notifications | Public Web Push certificate key from Firebase Console → Project settings → Cloud Messaging → Web Push certificates |
| `FIREBASE_PROJECT_ID` | Recommended | Firebase project ID; used by the push sender and boundary builder when it cannot be derived from `FIREBASE_CLIENT_EMAIL` |
| `GEMINI_MODEL` | Optional | Overrides the model preference list in `edge-functions/api/chat.js` |
| `FLAPPY_TRIGGER`, `FLAPPY_BIRD_URL`, `FLAPPY_GRAVITY`, `FLAPPY_GAP` | Optional | Overrides for the Flappy Bird feature |

The Steward redeploy action creates an empty Git commit with the message entered in the panel, advances the configured branch, and asks EdgeOne to build it. A successful webhook response means the build request was accepted; check EdgeOne **Build & Deploy** for the final build result.

The Stewards panel has separate **Quiz** and **Fallback** tabs. **Fallback locations** power the lightweight Hero map at `/fallback.html`; before a separate list is saved, the page uses a copy of the 1 Year tour. **Rebuild borders now** in the Quiz tab reads the 1 Year, 2 Year, and saved Fallback lists from Firestore, uses Natural Earth 50m plus historical maps, commits the generated boundary bundle and review list together, then requests an EdgeOne deployment. Grant the service account in `FIREBASE_CLIENT_EMAIL` the **Cloud Datastore Viewer** role (`roles/datastore.viewer`) on the Firebase project; this endpoint only reads Firestore. The local `npm run build:boundaries` command remains available for Natural Earth 10m detail on a computer. See [`content/BOUNDARIES.md`](content/BOUNDARIES.md) for setup and review details.

The construction-screen visitor message can be edited from the admin panel's **Dev Mode** card after unlocking it. Leave it blank to restore the default.

`edgeone.json` runs `npm run build` on each deployment. The build stamps every local JS/CSS URL with that file's content hash and gives each deployment a unique build ID. Open pages check the uncached HTML every 30 seconds and announce a new deployment before automatically reloading; users can choose **Not now** to stay on the current version. The HTML entry point is served with `no-store` so browsers receive the latest build ID and asset references. This is required because the site serves JavaScript with a one-year immutable browser cache policy. After publishing this change, verify the EdgeOne deployment log includes `Stamped ... local assets` and that `/js/00-site-config.js` has a versioned `?v=` URL in the deployed HTML.

Web push uses Firebase Cloud Messaging HTTP v1. Set `FIREBASE_WEB_PUSH_VAPID_KEY` to the **public** Web Push certificate key from Firebase Console > Project settings > Cloud Messaging > Web Push certificates. Publish the updated `firestore.rules` so guest browsers can save their own notification tokens.

To authorize the sender, open Google Cloud Console for the Firebase project used in `js/02-firebase-config.js` (currently `heroapp-cc053`), then go to **IAM & Admin > IAM > Grant access**. Add the service-account email stored in EdgeOne as `FIREBASE_CLIENT_EMAIL` (the `client_email` field in its JSON key). Grant **Firebase Cloud Messaging API Admin** (`roles/firebasecloudmessaging.admin`). This role includes `cloudmessaging.messages.create`; do not grant Owner.

The announcement endpoint also queries opted-in tokens in Firestore. Grant the same account **Cloud Datastore Viewer** (`roles/datastore.viewer`) so it can read the token documents. Expired-token deletion is best-effort with this read-only role. The roles are project-level; keep the service-account key only in EdgeOne secrets. Also enable **Firebase Cloud Messaging API** in Google Cloud Console > APIs & Services > Enabled APIs & services. The sender requests only the `firebase.messaging` and `datastore` OAuth scopes.

Users opt in under Settings ? Notifications. New announcements are sent to opted-in browsers; editing an announcement does not send a second alert. The sender reports separate errors for Firestore lookup and FCM send permissions, pointing to the IAM setting to check.

## Guest access and password profiles

Students do not create a username or enter an email address. Hero starts a Firebase Anonymous Authentication session automatically. The random guest ID exists only so Firebase can protect each browser's data and accept its scores.

Students may optionally set a password profile on the Profile page. The password is never stored; Hero uses a SHA-256 hash of it as the profile document ID (`playerProfiles/{hash}`). Entering the same password on another device loads that person's display name and score history, so a profile is portable across devices, with no recovery if the password is lost. Guest progress, streaks, and push-notification preferences still follow the browser's local Firebase session unless they are part of the saved profile.

The class survey is limited to one response per person per run. Answers are stored in the `surveys` collection, and the profile document records each completed run under `surveyRuns`, so the survey stays closed on every device once the profile has answered. Visitors without a profile are deduplicated per browser guest session. Existing Firebase Auth users and old Firestore records are left untouched; the site signs old non-steward sessions out and starts a guest session instead.

Legacy leaderboards included player names, so those old collections are now steward-only. The Hall of Heroes, Daily Challenge, and Flappy Bird now use guest-only collections and will start with no scores; legacy rows are preserved, not deleted.

## Project layout

- `index.html` contains page markup and loads the scripts in order.
- `js/00-site-config.js` and `js/02-firebase-config.js` are configuration. They stay at these paths because the middleware, edge functions, VS Code extension and release scripts read them there.
- Browser code is grouped by role, one feature per file:
  - `js/core/`: startup, Firebase, state and sync, the quiz engine, launch gate, auth, analytics collection and shared map code.
  - `js/features/`: student-facing features (Clio, intro, game modes, daily challenge, survey, profiles and so on).
  - `js/admin/`: steward and dev tools (quiz editor, dev mode, redeploy, inbox, analytics dashboard).
  - `js/ui/`: shared interface pieces (confirm dialog, animations, dropdowns, appearance switch).
  - `js/data/`: static content such as quotes.
  - `js/pages/`: entry scripts for `fallback.html` and `system.html`.
- These are classic scripts that share one global scope, so load order matters. The `<script>` order in `index.html` is the source of truth. A file can call functions from earlier files at load time, and from any file inside event handlers. New files must be added to `index.html` in the right place.
- `css/` contains stylesheets; rebuild generated Tailwind output with `npm run build:css` after changing Tailwind inputs.
- `edge-functions/api/` contains server-side EdgeOne endpoints. Secrets are read from `context.env` here.
- `firestore.rules` defines database permissions and must be published to the active Firebase project.
- `scripts/bump-version.js` and `npm run release:patch|minor|major` update the site and package versions.
- Run `npm run setup:git-hooks` once per clone to prefix VS Code/Git commit subjects with the version in `js/00-site-config.js`.
