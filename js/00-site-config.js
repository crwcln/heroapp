// ===== EDIT SITE SETTINGS HERE =====
// When you duplicate this repo, give it a new unique id and update the name.
// The id namespaces this site's Firestore data when projects share one Firebase database.
const SITE = {
  id: 'hero-2026',
  name: 'Hero',
  version: '1.5.1.5',
  tagline: 'STUDYING, REDEFINED.',

  // Public opening time: 7:00 PM EDT (UTC-4) on October 21, 2026.
  launchAt: '2026-11-23T01:30:00Z',

  // Increase intro to replay the opening film for everyone. Optional: set a custom MP4 path.
  intro: 3, 
  introVideo: 'media/hero-trailer.mp4', // Example: 'media/hero-intro.mp4'

  // Turn features off here rather than removing their source files.
  features: {
    clio: true,
    music: true,
    tutorial: true,
    cookies: true,
    secrets: true,
    flappyBird: true,
    randomLocations: true,
    liquidGlass: true, // site-wide refracting glass (nav, panels, cards, dialogs); needs no other setup
  },

  // Liquid Glass tuning. Optional; only used when features.liquidGlass is true.
  // style: 'soft' (default: glow + faint lines), 'contour' (clearer lines) or 'glow' (blobs only).
  // veil: 0..1 soft tint under the glass; raise it if text ever feels hard to read. Raise bend/highlight for a stronger look.
  // image: a same-origin picture to refract instead, e.g. 'media/glass-bg.jpg'.
  glass: { rimWidth: 28, bend: 1.1, dispersion: 0.1, zoom: 1.03, highlight: 0.55, veil: 0.22, style: 'soft', image: null },
}

// Site id is used by the Firestore paths throughout the app.
window.__app_id = SITE.id;
